import { randomBytes, randomUUID } from 'node:crypto'
import { posix } from 'node:path'
import { Readable } from 'node:stream'
import type { SftpTransfer } from '@prisma/client'
import { assertCurrentUserSession } from '../auth/current-session.js'
import type { JwtPayload } from '../../shared/guards.js'
import { AppError, ForbiddenError } from '../../shared/errors.js'
import { sftpPrincipal } from './sftp-principal.js'
import type { SftpService, SftpTransferChannel } from './sftp.service.js'
import { SftpTransferRemote } from './sftp-transfer-remote.js'
import { SftpTransferRepository, type ConfirmedChunk, type TransferPatch, type TransferScope } from './sftp-transfer.repository.js'
import { TRANSFER_CHUNK_BYTES, transferAuthBinding, transferDigest, transferError, transferRouteKey, validateTransferInput, validateTransferName } from './sftp-transfer-state.js'

interface Context { scope: TransferScope; role: string }
interface Effect { row: SftpTransfer; remote?: SftpTransferRemote; mutated: boolean; existingResources?: boolean; publicationAcknowledged?: boolean; persistenceUncertain?: boolean }

export class SftpTransferService {
  constructor(private readonly repository: SftpTransferRepository, private readonly sftp: SftpService) {}

  private async context(hostId: number): Promise<Context> {
    const principal = sftpPrincipal.getStore()
    if (!principal) throw new ForbiddenError()
    await assertCurrentUserSession({ ...principal, email: '', forcePasswordChange: false, stage: 'authenticated' } as JwtPayload)
    const scope = { hostId, tenantId: principal.tenantId, actorId: Number(principal.sub), authBinding: transferAuthBinding(principal) }
    await this.sftp.authorizeTransferHost(hostId, scope.actorId, scope.tenantId, principal.role)
    return { scope, role: principal.role }
  }

  private mutable(row: SftpTransfer, scope: TransferScope, revision: number, continuation = true): void {
    if (row.authBinding !== scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    if (!Number.isSafeInteger(revision) || revision !== row.revision) throw transferError('SFTP_OPERATION_IN_PROGRESS')
    if (continuation && row.expiresAt.getTime() <= Date.now()) throw transferError('SFTP_TRANSFER_EXPIRED', 410)
  }

  async create(hostId: number, input: { directory: string; name: string; size: number }, key: string): Promise<SftpTransfer> {
    let directory = input.directory
    if (directory !== '/') {
      let end = directory.length
      while (end > 0 && directory[end - 1] === '/') end--
      directory = directory.slice(0, end)
    }
    validateTransferInput(directory, input.name, input.size)
    if (!/^[\x21-\x7e]{16,128}$/.test(key)) throw transferError('SFTP_INVALID_TRANSFER', 422)
    const { scope } = await this.context(hostId)
    return this.repository.create({ ...scope, directory, requestedName: input.name, size: input.size,
      idempotencyKeyHash: transferDigest(key), requestFingerprint: transferDigest(JSON.stringify([scope.hostId, scope.authBinding, directory, input.name, input.size])) })
  }

  async get(hostId: number, id: string): Promise<SftpTransfer> {
    return this.repository.get(id, (await this.context(hostId)).scope)
  }

  private async refresh(effect: Effect, scope: TransferScope): Promise<SftpTransfer> {
    const current = await this.repository.get(effect.row.id, scope)
    if (current.state !== effect.row.state || current.claimOwner !== effect.row.claimOwner) throw transferError('SFTP_OPERATION_IN_PROGRESS')
    effect.row = current
    return current
  }

  private async change(effect: Effect, scope: TransferScope, patch: TransferPatch, kind: string, release = false): Promise<SftpTransfer> {
    const current = await this.refresh(effect, scope)
    effect.row = await this.repository.change(current.id, scope, current.revision, patch,
      { kind, ...(current.claimOwner ? { claimOwner: current.claimOwner } : {}), ...(release ? { slot: 'release' as const } : {}) })
    return effect.row
  }

  private async bind(effect: Effect, context: Context, channel: SftpTransferChannel): Promise<SftpTransferRemote> {
    if (effect.row.route !== null && transferRouteKey(effect.row.route) !== transferRouteKey(channel.route)) throw transferError('SFTP_ROUTE_CHANGED')
    await this.change(effect, context.scope, { route: channel.route }, 'route-confirmed')
    const remote = new SftpTransferRemote(channel, async () => {
      await this.refresh(effect, context.scope)
      if (['receiving', 'verifying'].includes(effect.row.state) && effect.row.cancelRequested) throw transferError('SFTP_CANCELLED')
      if (effect.row.state === 'publishing' && effect.row.cancelRequested) throw transferError('SFTP_CANCELLED_BEFORE_PUBLICATION')
      if (effect.row.cleanup !== 'cleaning' && effect.row.expiresAt.getTime() <= Date.now()) throw transferError('SFTP_TRANSFER_EXPIRED', 410)
      await channel.authorize()
    })
    effect.remote = remote
    return remote
  }

  private async failed(effect: Effect, context: Context, error: unknown): Promise<SftpTransfer> {
    const row = await this.refresh(effect, context.scope)
    const known = !effect.publicationAcknowledged && !effect.persistenceUncertain && (effect.remote ? effect.remote.quiescent : !effect.mutated)
    const resources = effect.mutated || effect.existingResources === true
    const cancelledBeforePublication = known && row.state === 'publishing' && error instanceof AppError && error.code === 'SFTP_CANCELLED_BEFORE_PUBLICATION'
    const state = known ? (cancelledBeforePublication || (row.cancelRequested && row.state !== 'publishing') ? 'cancelled' : 'failed') : 'unknown'
    const cleanup = !resources ? 'none' : known ? 'pending' : 'unknown'
    effect.row = await this.repository.change(row.id, context.scope, row.revision,
      { state, cleanup, writerState: known ? (resources ? 'closed' : 'none') : 'unknown',
        errorCode: known && error instanceof AppError ? error.code : known && error instanceof Error && 'code' in error && typeof error.code === 'number' ? `SFTP_REMOTE_STATUS_${error.code}` : known ? 'SFTP_TRANSFER_FAILED' : 'SFTP_RESULT_UNKNOWN' },
      { kind: cancelledBeforePublication ? 'cancelled-before-publication' : state, ...(row.claimOwner ? { claimOwner: row.claimOwner } : {}),
        ...(known ? { slot: 'release' as const } : {}), ...(known && !resources ? { releaseReservation: true } : {}) })
    return effect.row
  }

  private contentWithinDeadline(size: number, signal: AbortSignal, content: (size: number, signal: AbortSignal) => Promise<Readable>): Promise<Readable> {
    return new Promise((resolve, reject) => {
      const controller = new AbortController()
      let settled = false
      const stop = (): void => {
        if (settled) return
        settled = true; controller.abort(); clearTimeout(timer); signal.removeEventListener('abort', stop)
        reject(transferError('SFTP_CONTENT_TIMEOUT', 408))
      }
      const timer = setTimeout(stop, 30_000)
      signal.addEventListener('abort', stop, { once: true })
      if (signal.aborted) { stop(); return }
      void content(size, controller.signal).then(input => {
        if (settled) { input.destroy(); return }
        settled = true; clearTimeout(timer); signal.removeEventListener('abort', stop); resolve(input)
      }, error => {
        if (settled) return
        settled = true; clearTimeout(timer); signal.removeEventListener('abort', stop); reject(error instanceof Error ? error : new Error('SFTP_CONTENT_FAILED'))
      })
    })
  }

  async receive(hostId: number, id: string, revision: number, content: (size: number, signal: AbortSignal) => Promise<Readable>): Promise<SftpTransfer> {
    const context = await this.context(hostId)
    const previous = await this.repository.get(id, context.scope)
    this.mutable(previous, context.scope, revision)
    if (previous.state !== 'created' || previous.cancelRequested) throw transferError('SFTP_OPERATION_IN_PROGRESS')
    const marker = randomBytes(32).toString('hex')
    const row = await this.repository.change(id, context.scope, revision, { state: 'receiving', writerState: 'active',
      cleanup: 'pending', claimOwner: randomUUID(), markerHash: transferDigest(marker), tempDirectory: posix.join(previous.directory, `.nodeaccess-transfer-${previous.id}`) },
    { kind: 'receive-intent', slot: 'acquire' })
    const effect: Effect = { row, mutated: false }
    try {
      return await this.sftp.withTransferChannel(hostId, context.scope.actorId, context.scope.tenantId, context.role, async channel => {
        const remote = await this.bind(effect, context, channel)
        const uid = await remote.trustedDirectory(row.directory)
        await this.refresh(effect, context.scope)
        if (effect.row.cancelRequested) return this.failed(effect, context, transferError('SFTP_CANCELLED'))
        const input = await this.contentWithinDeadline(row.size, channel.signal, content)
        try {
          await channel.authorize()
          effect.mutated = true
          await remote.mkdir(row.tempDirectory!)
          await remote.writeMarker(posix.join(row.tempDirectory!, 'owner'), marker)
          await remote.verifyPrivateDirectory(row.tempDirectory!, row.markerHash!, uid)
          const hash = await remote.writePayload(posix.join(row.tempDirectory!, 'content'), input, row.size)
          await this.change(effect, context.scope, { state: 'verifying', writerState: 'closed' }, 'verify-intent')
          if (effect.row.cancelRequested) return this.change(effect, context.scope, { state: 'cancelled' }, 'cancelled', true)
          await channel.authorize()
          const verified = await remote.hashFile(posix.join(row.tempDirectory!, 'content'), row.size)
          if (verified !== hash) throw transferError('SFTP_CONTENT_MISMATCH')
          await remote.probePublication(row.tempDirectory!, row.markerHash!)
          await this.refresh(effect, context.scope)
          return this.change(effect, context.scope, { state: effect.row.cancelRequested ? 'cancelled' : 'ready', contentHash: hash, confirmedBytes: row.size }, 'content-verified', true)
        } finally { input.destroy() }
      })
    } catch (error) { return this.failed(effect, context, error) }
  }

  async prepareChunks(hostId: number, id: string, revision: number): Promise<SftpTransfer> {
    const context = await this.context(hostId), previous = await this.repository.get(id, context.scope)
    if (previous.authBinding !== context.scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    if (previous.state === 'paused') return previous
    this.mutable(previous, context.scope, revision)
    if (previous.state !== 'created' || previous.cancelRequested) throw transferError('SFTP_OPERATION_IN_PROGRESS')
    const marker = randomBytes(32).toString('hex')
    const row = await this.repository.change(id, context.scope, revision, { state: 'receiving', writerState: 'active', cleanup: 'pending',
      claimOwner: randomUUID(), markerHash: transferDigest(marker), tempDirectory: posix.join(previous.directory, `.nodeaccess-transfer-${id}`) }, { kind: 'prepare-intent', slot: 'acquire' })
    const effect: Effect = { row, mutated: false }
    try {
      return await this.sftp.withTransferChannel(hostId, context.scope.actorId, context.scope.tenantId, context.role, async channel => {
        const remote = await this.bind(effect, context, channel), uid = await remote.trustedDirectory(row.directory)
        effect.mutated = true
        await remote.mkdir(row.tempDirectory!)
        await remote.writeMarker(posix.join(row.tempDirectory!, 'owner'), marker)
        await remote.verifyPrivateDirectory(row.tempDirectory!, row.markerHash!, uid)
        await remote.writePayload(posix.join(row.tempDirectory!, 'content'), Readable.from([]), 0)
        return this.change(effect, context.scope, { state: 'paused', writerState: 'closed' }, 'prepared', true)
      })
    } catch (error) { return this.failed(effect, context, error) }
  }

  async confirmedChunks(hostId: number, id: string): Promise<ConfirmedChunk[]> {
    return this.repository.chunks(id, (await this.context(hostId)).scope)
  }

  async receiveChunk(hostId: number, id: string, revision: number, index: number, offset: number, hash: string, bytes: Buffer): Promise<SftpTransfer> {
    const context = await this.context(hostId), previous = await this.repository.get(id, context.scope)
    if (previous.authBinding !== context.scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    if (!Number.isSafeInteger(index) || index < 0 || index >= 32 || !Number.isSafeInteger(offset) || offset < 0
      || bytes.length < 1 || bytes.length > TRANSFER_CHUNK_BYTES || transferDigest(bytes) !== hash) throw transferError('SFTP_CONTENT_MISMATCH')
    const chunks = await this.repository.chunks(id, context.scope), existing = chunks[index]
    if (existing) {
      if (existing.offset !== offset || existing.size !== bytes.length || existing.hash !== hash) throw transferError('SFTP_IDEMPOTENCY_CONFLICT')
      return this.repository.get(id, context.scope) // Read after the observed commit; no remote effect or new event.
    }
    this.mutable(previous, context.scope, revision)
    if (previous.state !== 'paused' || previous.cancelRequested || previous.slotHeld || previous.writerState !== 'closed'
      || index !== chunks.length || offset !== previous.confirmedBytes || bytes.length !== Math.min(TRANSFER_CHUNK_BYTES, previous.size - offset)) throw transferError('SFTP_OPERATION_IN_PROGRESS')
    const row = await this.repository.change(id, context.scope, revision, { state: 'receiving', writerState: 'active', claimOwner: randomUUID() }, { kind: 'chunk-intent', slot: 'acquire' })
    const effect: Effect = { row, mutated: false, existingResources: true }
    try {
      return await this.sftp.withTransferChannel(hostId, context.scope.actorId, context.scope.tenantId, context.role, async channel => {
        const remote = await this.bind(effect, context, channel), uid = await remote.trustedDirectory(row.directory), path = posix.join(row.tempDirectory!, 'content')
        await remote.verifyPrivateDirectory(row.tempDirectory!, row.markerHash!, uid)
        await remote.verifyChunks(path, chunks, offset)
        effect.mutated = true
        await remote.writeChunk(path, bytes, offset)
        const chunk = { index, offset, size: bytes.length, hash }
        await remote.verifyChunks(path, [...chunks, chunk], offset + bytes.length)
        const current = await this.refresh(effect, context.scope)
        if (current.cancelRequested) return this.failed(effect, context, transferError('SFTP_CANCELLED'))
        effect.persistenceUncertain = true
        effect.row = await this.repository.change(id, context.scope, current.revision,
          { state: 'paused', writerState: 'closed', confirmedBytes: offset + bytes.length },
          { kind: 'chunk-confirmed', slot: 'release', claimOwner: current.claimOwner!, chunk })
        return effect.row
      })
    } catch (error) { return this.failed(effect, context, error) }
  }

  async finishChunks(hostId: number, id: string, revision: number): Promise<SftpTransfer> {
    const context = await this.context(hostId), previous = await this.repository.get(id, context.scope)
    if (previous.authBinding !== context.scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    if (['ready', 'completed'].includes(previous.state)) return previous
    this.mutable(previous, context.scope, revision)
    if (previous.state !== 'paused' || previous.confirmedBytes !== previous.size || previous.cancelRequested) throw transferError('SFTP_OPERATION_IN_PROGRESS')
    const chunks = await this.repository.chunks(id, context.scope)
    const row = await this.repository.change(id, context.scope, revision, { state: 'verifying', writerState: 'active', claimOwner: randomUUID() }, { kind: 'chunks-verify-intent', slot: 'acquire' })
    const effect: Effect = { row, mutated: false, existingResources: true }
    try {
      return await this.sftp.withTransferChannel(hostId, context.scope.actorId, context.scope.tenantId, context.role, async channel => {
        const remote = await this.bind(effect, context, channel), uid = await remote.trustedDirectory(row.directory)
        await remote.verifyPrivateDirectory(row.tempDirectory!, row.markerHash!, uid)
        const hash = await remote.verifyChunks(posix.join(row.tempDirectory!, 'content'), chunks, row.size)
        effect.mutated = true
        await remote.probePublication(row.tempDirectory!, row.markerHash!)
        return this.change(effect, context.scope, { state: 'ready', writerState: 'closed', contentHash: hash }, 'chunks-verified', true)
      })
    } catch (error) { return this.failed(effect, context, error) }
  }

  async cancel(hostId: number, id: string, revision: number): Promise<SftpTransfer> {
    const { scope } = await this.context(hostId), row = await this.repository.get(id, scope)
    if (row.authBinding !== scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    if (['completed', 'cancelled', 'failed', 'expired', 'unknown'].includes(row.state) || row.cancelRequested) return row
    this.mutable(row, scope, revision, false)
    if (row.state === 'created') return this.repository.change(id, scope, revision, { state: 'cancelled', cancelRequested: true }, { kind: 'cancelled', releaseReservation: true })
    if (['paused', 'ready', 'conflict'].includes(row.state) && !row.slotHeld) return this.repository.change(id, scope, revision, { state: 'cancelled', cancelRequested: true }, { kind: 'cancelled' })
    return this.repository.change(id, scope, revision, { cancelRequested: true }, { kind: 'cancel-requested' })
  }

  private candidate(name: string, attempt: number): string {
    if (!attempt) return name
    const extension = posix.extname(name), base = name.slice(0, name.length - extension.length)
    const candidate = `${base} (${attempt})${extension}`
    validateTransferName(candidate)
    return candidate
  }

  async publish(hostId: number, id: string, revision: number, name?: string, keepBoth = false): Promise<SftpTransfer> {
    const context = await this.context(hostId), previous = await this.repository.get(id, context.scope)
    if (previous.authBinding !== context.scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    if (previous.state === 'completed') return previous
    this.mutable(previous, context.scope, revision)
    if (!['ready', 'conflict'].includes(previous.state) || previous.cancelRequested || !previous.contentHash || !previous.tempDirectory || !previous.markerHash) throw transferError('SFTP_OPERATION_IN_PROGRESS')
    const requestedName = name ?? previous.requestedName
    validateTransferName(requestedName)
    let row = previous
    for (let attempt = 0; attempt < (keepBoth ? 10 : 1); attempt++) {
      const finalPath = posix.join(row.directory, this.candidate(requestedName, attempt))
      row = await this.repository.change(id, context.scope, row.revision,
        { state: 'publishing', finalPath, claimOwner: randomUUID(), errorCode: null }, { kind: 'publish-intent', slot: 'acquire' })
      const effect: Effect = { row, mutated: false, existingResources: true }
      try {
        row = await this.sftp.withTransferChannel(hostId, context.scope.actorId, context.scope.tenantId, context.role, async channel => {
          const remote = await this.bind(effect, context, channel)
          const uid = await remote.trustedDirectory(row.directory)
          await remote.verifyPrivateDirectory(row.tempDirectory!, row.markerHash!, uid)
          if (await remote.hashFile(posix.join(row.tempDirectory!, 'content'), row.size) !== row.contentHash) throw transferError('SFTP_CONTENT_MISMATCH')
          await channel.authorize()
          await this.refresh(effect, context.scope)
          if (effect.row.cancelRequested) return this.change(effect, context.scope, { state: 'cancelled' }, 'cancelled-before-publication', true)
          if (await remote.exists(finalPath)) return this.change(effect, context.scope, { state: 'conflict', errorCode: 'SFTP_DESTINATION_EXISTS' }, 'destination-conflict', true)
          effect.mutated = true
          await remote.hardlink(posix.join(row.tempDirectory!, 'content'), finalPath)
          // A later cancellation cannot undo an acknowledged publication.
          effect.publicationAcknowledged = true
          return this.change(effect, context.scope, { state: 'completed', errorCode: null }, 'publication-confirmed', true)
        })
      } catch (error) {
        row = await this.failed(effect, context, error)
      }
      if (row.state !== 'conflict') return row
    }
    return row
  }

  async cleanup(hostId: number, id: string, revision: number): Promise<SftpTransfer> {
    const context = await this.context(hostId), previous = await this.repository.get(id, context.scope)
    if (previous.authBinding !== context.scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    if (previous.cleanup === 'removed' || previous.reservationReleasedAt) return previous
    this.mutable(previous, context.scope, revision, false)
    if (!['completed', 'cancelled', 'failed', 'expired'].includes(previous.state) || previous.cleanup !== 'pending'
      || previous.writerState !== 'closed' || previous.slotHeld || !previous.tempDirectory || !previous.markerHash) throw transferError('SFTP_RESULT_UNKNOWN')
    const row = await this.repository.change(id, context.scope, revision, { cleanup: 'cleaning', claimOwner: randomUUID() }, { kind: 'cleanup-intent', slot: 'acquire' })
    const effect: Effect = { row, mutated: false }
    try {
      return await this.sftp.withTransferChannel(hostId, context.scope.actorId, context.scope.tenantId, context.role, async channel => {
        const remote = await this.bind(effect, context, channel)
        const uid = await remote.trustedDirectory(row.directory)
        if (await remote.exists(row.tempDirectory!)) {
          await remote.verifyPrivateDirectory(row.tempDirectory!, row.markerHash!, uid)
          await channel.authorize()
          effect.mutated = true
          const content = posix.join(row.tempDirectory!, 'content')
          if (await remote.exists(content)) await remote.unlink(content)
          const probe = posix.join(row.tempDirectory!, 'probe')
          if (await remote.exists(probe)) await remote.unlink(probe)
          await remote.unlink(posix.join(row.tempDirectory!, 'owner'))
          await remote.rmdir(row.tempDirectory!)
        }
        const current = await this.refresh(effect, context.scope)
        effect.row = await this.repository.change(id, context.scope, current.revision, { cleanup: 'removed' },
          { kind: 'cleanup-confirmed', slot: 'release', releaseReservation: true, claimOwner: current.claimOwner! })
        return effect.row
      })
    } catch {
      const current = await this.refresh(effect, context.scope)
      // Preserve publication truth and all reservations if cleanup cannot be proven.
      return this.repository.change(id, context.scope, current.revision, { cleanup: 'unknown', errorCode: 'SFTP_CLEANUP_UNKNOWN' },
        { kind: 'cleanup-unknown', claimOwner: current.claimOwner! })
    }
  }

  async inspect(hostId: number, id: string, revision: number): Promise<{ state: string; revision: number; destination: string; publicationConfirmed: boolean; reason: string; reservationsRetained: boolean }> {
    const context = await this.context(hostId)
    let row = await this.repository.get(id, context.scope)
    if (row.authBinding !== context.scope.authBinding) throw transferError('SFTP_SESSION_CHANGED', 403)
    if (['receiving', 'verifying', 'publishing'].includes(row.state)) {
      this.mutable(row, context.scope, revision, false)
      if (Date.now() - row.updatedAt.getTime() < 7 * 60_000) throw transferError('SFTP_OPERATION_IN_PROGRESS')
      // Fence stale persistence only. This neither stops nor replaces the old remote writer.
      row = await this.repository.change(id, context.scope, revision,
        { state: 'unknown', writerState: 'unknown', cleanup: 'unknown', errorCode: 'SFTP_RESULT_UNKNOWN' },
        { kind: 'interruption-observed', ...(row.claimOwner ? { claimOwner: row.claimOwner } : {}) })
    }
    // An uncertain writer still owns its distributed slot. Inspection must not bypass that budget.
    return { state: row.state, revision: row.revision, destination: 'not_observed', publicationConfirmed: row.state === 'completed',
      reason: row.state === 'unknown' ? 'SFTP_PREVIOUS_EFFECT_NOT_CONFIRMED' : 'SFTP_DURABLE_STATE_OBSERVED', reservationsRetained: row.reservationReleasedAt === null }
  }
}
