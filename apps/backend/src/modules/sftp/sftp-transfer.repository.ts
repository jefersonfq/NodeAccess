import { randomUUID } from 'node:crypto'
import type { Prisma, PrismaClient, SftpTransfer, SftpTransferChunk } from '@prisma/client'
import { NotFoundError } from '../../shared/errors.js'
import { assertTransferTransition, TRANSFER_LIMITS, transferError, transferProjection, transferRouteKey } from './sftp-transfer-state.js'

export interface TransferScope { tenantId: number; actorId: number; hostId: number; authBinding: string }
export interface CreateTransfer extends TransferScope {
  directory: string; requestedName: string; size: number; idempotencyKeyHash: string; requestFingerprint: string
}
export type TransferPatch = Partial<Pick<SftpTransfer, 'state' | 'cancelRequested' | 'tempDirectory' | 'markerHash'
  | 'contentHash' | 'confirmedBytes' | 'cleanup' | 'writerState' | 'claimOwner' | 'errorCode' | 'finalPath'>> & { route?: Prisma.InputJsonValue }
type Tx = Prisma.TransactionClient
export type ConfirmedChunk = Pick<SftpTransferChunk, 'index' | 'offset' | 'size' | 'hash'>

export class SftpTransferRepository {
  constructor(private readonly db: PrismaClient) {}

  private async transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try { return await this.db.$transaction(work, { maxWait: 3000, timeout: 5000, isolationLevel: 'ReadCommitted' }) }
      catch (error) {
        if (attempt >= 2 || !(error instanceof Error) || !('code' in error) || !['P2034', 'P2002'].includes(String(error.code))) throw error
      }
    }
  }

  private async buckets(tx: Tx, scope: TransferScope): Promise<void> {
    // Native atomic insert/update locks existing rows; never a Prisma read-then-insert race.
    for (const actorId of [0, scope.actorId]) {
      await tx.$executeRaw`INSERT INTO sftp_transfer_quotas (tenant_id, actor_id) VALUES (${scope.tenantId}, ${actorId}) ON DUPLICATE KEY UPDATE operations = operations`
    }
  }

  private async reserve(tx: Tx, input: CreateTransfer): Promise<void> {
    for (const actorId of [0, input.actorId]) {
      const tenant = actorId === 0
      const result = await tx.sftpTransferQuota.updateMany({ where: {
        tenantId: input.tenantId, actorId, operations: { lt: tenant ? TRANSFER_LIMITS.tenantOperations : TRANSFER_LIMITS.actorOperations },
        reservedBytes: { lte: BigInt((tenant ? TRANSFER_LIMITS.tenantBytes : TRANSFER_LIMITS.actorBytes) - input.size) },
      }, data: { operations: { increment: 1 }, reservedBytes: { increment: input.size } } })
      if (result.count !== 1) throw transferError('SFTP_CAPACITY_EXCEEDED', 429)
    }
  }

  private async event(tx: Tx, row: SftpTransfer, kind: string): Promise<void> {
    const payload = transferProjection(row)
    await tx.sftpTransferEvent.create({ data: { id: randomUUID(), transferId: row.id, revision: row.revision,
      tenantId: row.tenantId, actorId: row.actorId, hostId: row.hostId, state: row.state,
      payload: { ...payload, kind } } })
  }

  private sameCreation(row: SftpTransfer, input: CreateTransfer): SftpTransfer {
    if (row.requestFingerprint !== input.requestFingerprint || row.authBinding !== input.authBinding) throw transferError('SFTP_IDEMPOTENCY_CONFLICT')
    return row
  }

  async create(input: CreateTransfer): Promise<SftpTransfer> {
    const key = { tenantId: input.tenantId, actorId: input.actorId, idempotencyKeyHash: input.idempotencyKeyHash }
    try {
      return await this.transaction(async tx => {
        await this.buckets(tx, input)
        // Current read after admission lock, including the last available quota slot.
        const previous = await tx.sftpTransfer.findUnique({ where: { tenantId_actorId_idempotencyKeyHash: key } })
        if (previous) return this.sameCreation(previous, input)
        await this.reserve(tx, input)
        const row = await tx.sftpTransfer.create({ data: { ...input, id: randomUUID(), expiresAt: new Date(Date.now() + 24 * 60 * 60_000) } })
        await this.event(tx, row, 'created')
        return row
      })
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2002') {
        const previous = await this.db.sftpTransfer.findUnique({ where: { tenantId_actorId_idempotencyKeyHash: key } })
        if (previous) return this.sameCreation(previous, input)
      }
      throw error
    }
  }

  async get(id: string, scope: TransferScope): Promise<SftpTransfer> {
    const row = await this.db.sftpTransfer.findFirst({ where: { id, tenantId: scope.tenantId, actorId: scope.actorId, hostId: scope.hostId } })
    if (!row) throw new NotFoundError('Transferência')
    return row
  }

  async change(id: string, scope: TransferScope, revision: number, patch: TransferPatch,
    options: { kind: string; slot?: 'acquire' | 'release'; releaseReservation?: boolean; claimOwner?: string; chunk?: ConfirmedChunk }): Promise<SftpTransfer> {
    return this.transaction(async tx => {
      await this.buckets(tx, scope)
      const previous = await tx.sftpTransfer.findFirst({ where: { id, tenantId: scope.tenantId, actorId: scope.actorId, hostId: scope.hostId } })
      if (!previous) throw new NotFoundError('Transferência')
      if (previous.authBinding !== scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
      if (previous.revision !== revision) throw transferError('SFTP_OPERATION_IN_PROGRESS')
      assertTransferTransition(previous.state, patch.state ?? previous.state)
      if (previous.state === 'publishing' && patch.state === 'cancelled' && options.kind !== 'cancelled-before-publication') throw transferError('SFTP_RESULT_UNKNOWN')
      if (patch.tempDirectory !== undefined && previous.state !== 'created') throw transferError('SFTP_OPERATION_IN_PROGRESS')
      if (patch.route !== undefined && previous.route !== null && transferRouteKey(previous.route) !== transferRouteKey(patch.route)) throw transferError('SFTP_OPERATION_IN_PROGRESS')
      if (patch.route !== undefined) transferRouteKey(patch.route)
      if (options.slot === 'acquire' && options.releaseReservation) throw transferError('SFTP_OPERATION_IN_PROGRESS')
      const cancelOnly = Object.keys(patch).length === 1 && patch.cancelRequested === true && !options.slot && !options.releaseReservation
      if (previous.slotHeld && !cancelOnly && options.claimOwner !== previous.claimOwner) throw transferError('SFTP_OPERATION_IN_PROGRESS')
      if (patch.claimOwner !== undefined && options.slot !== 'acquire') throw transferError('SFTP_OPERATION_IN_PROGRESS')
      const activeResult = ['receiving', 'verifying', 'publishing'].includes(patch.state ?? previous.state)
        || (patch.cleanup ?? previous.cleanup) === 'cleaning'
      const holdsSlot = options.slot ? options.slot === 'acquire' : previous.slotHeld
      if (activeResult && (!holdsSlot || !(patch.claimOwner ?? previous.claimOwner))) throw transferError('SFTP_OPERATION_IN_PROGRESS')
      if (options.slot === 'acquire') {
        if (previous.slotHeld || previous.reservationReleasedAt) throw transferError('SFTP_OPERATION_IN_PROGRESS')
        if (previous.state === 'unknown' || previous.writerState === 'unknown') throw transferError('SFTP_RESULT_UNKNOWN')
        if (!patch.claimOwner || (!['receiving', 'verifying', 'publishing'].includes(patch.state ?? '') && patch.cleanup !== 'cleaning')) throw transferError('SFTP_OPERATION_IN_PROGRESS')
        for (const actorId of [0, scope.actorId]) {
          const changed = await tx.sftpTransferQuota.updateMany({ where: { tenantId: scope.tenantId, actorId,
            activeEffects: { lt: actorId === 0 ? TRANSFER_LIMITS.tenantActive : TRANSFER_LIMITS.actorActive } },
          data: { activeEffects: { increment: 1 } } })
          if (changed.count !== 1) throw transferError('SFTP_CAPACITY_EXCEEDED', 429)
        }
      }
      if (options.slot === 'release' && previous.slotHeld) {
        if ((patch.writerState ?? previous.writerState) !== 'closed' && (patch.writerState ?? previous.writerState) !== 'none') throw transferError('SFTP_RESULT_UNKNOWN')
        if (['receiving', 'verifying', 'publishing', 'unknown'].includes(patch.state ?? previous.state)
          || ['cleaning', 'unknown'].includes(patch.cleanup ?? previous.cleanup)) throw transferError('SFTP_RESULT_UNKNOWN')
        await tx.sftpTransferQuota.updateMany({ where: { tenantId: scope.tenantId, actorId: { in: [0, scope.actorId] } }, data: { activeEffects: { decrement: 1 } } })
      }
      if (options.releaseReservation && !previous.reservationReleasedAt) {
        const cleanup = patch.cleanup ?? previous.cleanup
        const writer = patch.writerState ?? previous.writerState
        const state = patch.state ?? previous.state
        if (!['none', 'removed'].includes(cleanup) || !['none', 'closed'].includes(writer)
          || !['completed', 'cancelled', 'failed', 'expired'].includes(state)
          || (previous.slotHeld && options.slot !== 'release')) throw transferError('SFTP_RESULT_UNKNOWN')
        await tx.sftpTransferQuota.updateMany({ where: { tenantId: scope.tenantId, actorId: { in: [0, scope.actorId] } },
          data: { operations: { decrement: 1 }, reservedBytes: { decrement: previous.size } } })
      }
      if (options.chunk) {
        const chunk = options.chunk, count = await tx.sftpTransferChunk.count({ where: { transferId: id } })
        if (previous.state !== 'receiving' || patch.state !== 'paused' || patch.writerState !== 'closed' || options.slot !== 'release'
          || chunk.index !== count || chunk.offset !== previous.confirmedBytes || chunk.size !== Math.min(1048576, previous.size - chunk.offset)
          || chunk.size <= 0 || patch.confirmedBytes !== chunk.offset + chunk.size || !/^[a-f0-9]{64}$/.test(chunk.hash)) throw transferError('SFTP_CONTENT_MISMATCH')
        await tx.sftpTransferChunk.create({ data: { transferId: id, ...chunk } })
      }
      if ((patch.state ?? previous.state) === 'paused' && ((patch.writerState ?? previous.writerState) !== 'closed' || holdsSlot)) throw transferError('SFTP_RESULT_UNKNOWN')
      const changed = await tx.sftpTransfer.updateMany({ where: { id, revision }, data: {
        ...patch, revision: { increment: 1 },
        ...(options.slot ? { slotHeld: options.slot === 'acquire', ...(options.slot === 'release' ? { claimOwner: null } : {}) } : {}),
        ...(options.releaseReservation && !previous.reservationReleasedAt ? { reservationReleasedAt: new Date() } : {}),
      } })
      if (changed.count !== 1) throw transferError('SFTP_OPERATION_IN_PROGRESS')
      const row = await tx.sftpTransfer.findUniqueOrThrow({ where: { id } })
      if (row.state === 'completed' && (!row.contentHash || row.confirmedBytes !== row.size)) throw transferError('SFTP_CONTENT_MISMATCH')
      await this.event(tx, row, options.kind)
      return row
    })
  }

  async chunks(id: string, scope: TransferScope): Promise<ConfirmedChunk[]> {
    const row = await this.get(id, scope)
    if (row.authBinding !== scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    return this.db.sftpTransferChunk.findMany({ where: { transferId: id }, orderBy: { index: 'asc' }, take: 32,
      select: { index: true, offset: true, size: true, hash: true } })
  }
}
