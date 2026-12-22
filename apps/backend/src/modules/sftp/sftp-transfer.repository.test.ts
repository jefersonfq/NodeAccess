import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import type { PrismaClient, SftpTransfer } from '@prisma/client'
import { SftpTransferRepository, type ConfirmedChunk, type CreateTransfer, type TransferScope } from './sftp-transfer.repository.js'
import { transferDigest } from './sftp-transfer-state.js'

const scope: TransferScope = { tenantId: 3, actorId: 2, hostId: 7, authBinding: 'a'.repeat(64) }
function fixture() {
  let rows: SftpTransfer[] = [], events: unknown[] = [], chunks: Array<ConfirmedChunk & { transferId: string }> = []
  let buckets: Array<{ tenantId: number; actorId: number; operations: number; reservedBytes: number; activeEffects: number }> = []
  const hooks = { failEvent: false }
  const match = (row: SftpTransfer, where: Partial<TransferScope> & { id?: string }) => Object.entries(where).every(([key, value]) => row[key as keyof SftpTransfer] === value)
  type Delta = { increment?: number; decrement?: number }
  const tx = {
    $executeRaw(_sql: TemplateStringsArray, tenantId: number, actorId: number) { if (!buckets.some(row => row.tenantId === tenantId && row.actorId === actorId)) buckets.push({ tenantId, actorId, operations: 0, reservedBytes: 0, activeEffects: 0 }); return Promise.resolve(1) },
    sftpTransferQuota: {
      updateMany({ where, data }: { where: { tenantId: number; actorId: number | { in: number[] }; operations?: { lt: number }; reservedBytes?: { lte: bigint }; activeEffects?: { lt: number } }; data: { operations?: Delta; reservedBytes?: Delta; activeEffects?: Delta } }) {
        const matches = buckets.filter(row => row.tenantId === where.tenantId && (typeof where.actorId === 'number' ? row.actorId === where.actorId : where.actorId.in.includes(row.actorId))
          && (!where.operations || row.operations < where.operations.lt) && (!where.reservedBytes || BigInt(row.reservedBytes) <= where.reservedBytes.lte) && (!where.activeEffects || row.activeEffects < where.activeEffects.lt))
        for (const row of matches) for (const key of ['operations', 'reservedBytes', 'activeEffects'] as const) if (data[key]) row[key] += (data[key].increment ?? 0) - (data[key].decrement ?? 0)
        return Promise.resolve({ count: matches.length })
      },
    },
    sftpTransfer: {
      findFirst: ({ where }: { where: Partial<TransferScope> & { id?: string } }) => Promise.resolve(structuredClone(rows.find(row => match(row, where)) ?? null)),
      findUnique: ({ where }: { where: { id?: string; tenantId_actorId_idempotencyKeyHash?: { tenantId: number; actorId: number; idempotencyKeyHash: string } } }) => Promise.resolve(structuredClone(rows.find(row => where.id ? row.id === where.id : row.tenantId === where.tenantId_actorId_idempotencyKeyHash?.tenantId && row.actorId === where.tenantId_actorId_idempotencyKeyHash.actorId && row.idempotencyKeyHash === where.tenantId_actorId_idempotencyKeyHash.idempotencyKeyHash) ?? null)),
      findUniqueOrThrow: ({ where }: { where: { id: string } }) => Promise.resolve(structuredClone(rows.find(row => row.id === where.id)!)),
      create({ data }: { data: CreateTransfer & { id: string; expiresAt: Date } }) {
        const row: SftpTransfer = { ...data, state: 'created', revision: 0, cancelRequested: false, finalPath: null, tempDirectory: null, markerHash: null, contentHash: null,
          confirmedBytes: 0, route: null, cleanup: 'none', writerState: 'none', claimOwner: null, slotHeld: false, reservationReleasedAt: null, errorCode: null, createdAt: new Date(), updatedAt: new Date() }
        rows.push(row); return Promise.resolve(structuredClone(row))
      },
      updateMany({ where, data }: { where: { id: string; revision: number }; data: Partial<Omit<SftpTransfer, 'revision'>> & { revision: { increment: number } } }) {
        const row = rows.find(item => item.id === where.id && item.revision === where.revision)
        if (!row) return Promise.resolve({ count: 0 })
        Object.assign(row, structuredClone(data), { revision: row.revision + data.revision.increment }); return Promise.resolve({ count: 1 })
      },
    },
    sftpTransferEvent: { create({ data }: { data: unknown }) { if (hooks.failEvent) return Promise.reject(new Error('event unavailable')); events.push(structuredClone(data)); return Promise.resolve(data) } },
    sftpTransferChunk: {
      count: ({ where }: { where: { transferId: string } }) => Promise.resolve(chunks.filter(row => row.transferId === where.transferId).length),
      create({ data }: { data: ConfirmedChunk & { transferId: string } }) { chunks.push(structuredClone(data)); return Promise.resolve(data) },
      findMany: ({ where }: { where: { transferId: string } }) => Promise.resolve(structuredClone(chunks.filter(row => row.transferId === where.transferId))),
    },
  }
  const db = { ...tx, async $transaction<T>(work: (client: typeof tx) => Promise<T>): Promise<T> {
    const snapshot = structuredClone({ rows, events, chunks, buckets })
    try { return await work(tx) } catch (error) { rows = snapshot.rows; events = snapshot.events; chunks = snapshot.chunks; buckets = snapshot.buckets; throw error }
  } }
  const repo = new SftpTransferRepository(db as unknown as PrismaClient)
  const input = (): CreateTransfer => ({ ...scope, directory: '/home/test', requestedName: 'a', size: 1, idempotencyKeyHash: transferDigest(randomUUID()), requestFingerprint: 'b'.repeat(64) })
  return { repo, input, hooks, snapshot: () => structuredClone({ rows, events, chunks, buckets }) }
}
describe('durable transfer transaction invariants (controlled database)', () => {
  it('reserves once, rejects divergent replay, and keeps historical tenant scope', async () => {
    const s = fixture(), input = s.input(), row = await s.repo.create(input)
    expect((await s.repo.create(input)).id).toBe(row.id)
    expect(s.snapshot().buckets.every(bucket => bucket.operations === 1 && bucket.reservedBytes === 1)).toBe(true)
    await expect(s.repo.create({ ...input, requestFingerprint: 'c'.repeat(64) })).rejects.toMatchObject({ code: 'SFTP_IDEMPOTENCY_CONFLICT' })
    await expect(s.repo.get(row.id, { ...scope, tenantId: 4 })).rejects.toThrow()
    await expect(s.repo.change(row.id, { ...scope, authBinding: 'c'.repeat(64) }, row.revision, { state: 'cancelled' }, { kind: 'cancelled' })).rejects.toMatchObject({ code: 'SFTP_SESSION_CHANGED' })
  })
  it('rejects admission beyond actor quota without consuming tenant quota', async () => {
    const s = fixture()
    for (let i = 0; i < 8; i++) await s.repo.create(s.input())
    await expect(s.repo.create(s.input())).rejects.toMatchObject({ code: 'SFTP_CAPACITY_EXCEEDED' })
    expect(s.snapshot().buckets.every(bucket => bucket.operations === 8)).toBe(true)
  })
  it('commits chunk, event, bytes and release together, then releases resources only once', async () => {
    const s = fixture(), initial = await s.repo.create(s.input()), claimOwner = randomUUID()
    let row = await s.repo.change(initial.id, scope, initial.revision, { state: 'receiving', writerState: 'active', cleanup: 'pending', claimOwner }, { kind: 'intent', slot: 'acquire' })
    await expect(s.repo.change(row.id, scope, row.revision, { writerState: 'closed' }, { kind: 'bad-release', slot: 'release', claimOwner })).rejects.toMatchObject({ code: 'SFTP_OPERATION_IN_PROGRESS' })
    row = await s.repo.change(row.id, scope, row.revision, { state: 'paused', writerState: 'closed', confirmedBytes: 1 }, { kind: 'chunk-confirmed', claimOwner, slot: 'release', chunk: { index: 0, offset: 0, size: 1, hash: 'd'.repeat(64) } })
    expect(await s.repo.chunks(row.id, scope)).toHaveLength(1)
    expect(s.snapshot().buckets.every(bucket => bucket.activeEffects === 0 && bucket.reservedBytes === 1)).toBe(true)
    row = await s.repo.change(row.id, scope, row.revision, { state: 'cancelled', cancelRequested: true }, { kind: 'cancelled' })
    row = await s.repo.change(row.id, scope, row.revision, { cleanup: 'cleaning', claimOwner }, { kind: 'cleanup-intent', slot: 'acquire' })
    row = await s.repo.change(row.id, scope, row.revision, { cleanup: 'removed' }, { kind: 'cleaned', slot: 'release', claimOwner, releaseReservation: true })
    await s.repo.change(row.id, scope, row.revision, {}, { kind: 'observed', releaseReservation: true })
    expect(s.snapshot().buckets.every(bucket => bucket.operations === 0 && bucket.activeEffects === 0 && bucket.reservedBytes === 0)).toBe(true)
  })
  it('rolls back state and quota if event persistence fails', async () => {
    const s = fixture(), row = await s.repo.create(s.input()), before = s.snapshot()
    s.hooks.failEvent = true
    await expect(s.repo.change(row.id, scope, row.revision, { state: 'cancelled' }, { kind: 'cancelled', releaseReservation: true })).rejects.toThrow('event unavailable')
    expect(s.snapshot()).toEqual(before)
  })
  it('rejects active phases without claims and retains uncertain effects indefinitely', async () => {
    const s = fixture(), initial = await s.repo.create(s.input()), claimOwner = randomUUID()
    await expect(s.repo.change(initial.id, scope, 0, { state: 'receiving' }, { kind: 'missing-slot' })).rejects.toThrow()
    let row = await s.repo.change(initial.id, scope, 0, { state: 'receiving', writerState: 'active', claimOwner, cleanup: 'pending' }, { kind: 'intent', slot: 'acquire' })
    row = await s.repo.change(row.id, scope, row.revision, { state: 'unknown', writerState: 'unknown', cleanup: 'unknown' }, { kind: 'unknown', claimOwner })
    await expect(s.repo.change(row.id, scope, row.revision, { writerState: 'closed' }, { kind: 'ttl-is-not-proof', slot: 'release', releaseReservation: true, claimOwner })).rejects.toThrow()
    expect(s.snapshot().buckets.every(bucket => bucket.activeEffects === 1 && bucket.operations === 1)).toBe(true)
  })
})
