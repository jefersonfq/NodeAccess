import Fastify, { type FastifyInstance, type FastifyRequest, type FastifyReply } from 'fastify'
import multipart from '@fastify/multipart'
import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SftpTransfer } from '@prisma/client'
import type { JwtPayload } from '../../shared/guards.js'
import { sftpTransferRoutes } from './sftp-transfer.routes.js'
import { transferAuthBinding, transferDigest } from './sftp-transfer-state.js'
import type { SftpTransferService } from './sftp-transfer.service.js'
import { sftpAuditRoutes } from './sftp-audit.routes.js'
import type { SftpAuditService } from './sftp-audit.service.js'

const principal = { sub: '2', tenantId: 3, role: 'user' as const, sid: randomUUID(), sessionVersion: 1, isPlatformAdmin: false, canManageHosts: false, canViewLiveSessions: false }
vi.mock('../../shared/guards.js', () => ({
  requireAuth: (request: FastifyRequest, _reply: FastifyReply, done: () => void) => { request.jwtUser = principal as JwtPayload; done() },
  requireAdmin: (_request: FastifyRequest, _reply: FastifyReply, done: () => void) => { done() },
}))
const apps: FastifyInstance[] = []
afterEach(async () => { for (const app of apps.splice(0)) await app.close() })
async function fixture() {
  const row: SftpTransfer = { id: randomUUID(), tenantId: 3, actorId: 2, hostId: 7, authBinding: transferAuthBinding(principal), idempotencyKeyHash: 'a'.repeat(64), requestFingerprint: 'b'.repeat(64), directory: '/home/test', requestedName: 'a', size: 1,
    state: 'created', revision: 0, cancelRequested: false, finalPath: null, tempDirectory: null, markerHash: null, contentHash: null, confirmedBytes: 0, route: null, cleanup: 'none', writerState: 'none', claimOwner: null, slotHeld: false, reservationReleasedAt: null, errorCode: null, createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }
  const service = {
    create: vi.fn<SftpTransferService['create']>().mockResolvedValue(row), get: vi.fn<SftpTransferService['get']>().mockResolvedValue(row),
    prepareChunks: vi.fn<SftpTransferService['prepareChunks']>().mockResolvedValue(row), finishChunks: vi.fn<SftpTransferService['finishChunks']>().mockResolvedValue(row),
    receiveChunk: vi.fn<SftpTransferService['receiveChunk']>().mockResolvedValue(row), confirmedChunks: vi.fn<SftpTransferService['confirmedChunks']>().mockResolvedValue([]),
    receive: vi.fn<SftpTransferService['receive']>().mockImplementation(async (_host, _id, _revision, content) => {
      const input = await content(row.size, new AbortController().signal)
      const parts: Buffer[] = []; for await (const bytes of input) parts.push(bytes as Buffer)
      expect(Buffer.concat(parts).toString()).toBe('x'); return row
    }),
    publish: vi.fn<SftpTransferService['publish']>().mockResolvedValue(row), cancel: vi.fn<SftpTransferService['cancel']>().mockResolvedValue(row),
    cleanup: vi.fn<SftpTransferService['cleanup']>().mockResolvedValue(row), inspect: vi.fn<SftpTransferService['inspect']>().mockResolvedValue({ state: 'unknown', revision: 1, destination: 'not_observed', publicationConfirmed: false, reason: 'SFTP_PREVIOUS_EFFECT_NOT_CONFIRMED', reservationsRetained: true }),
  }
  const app = Fastify(); apps.push(app); await app.register(multipart); await app.register(instance => sftpTransferRoutes(instance, service as unknown as SftpTransferService), { prefix: '/sftp' })
  await app.ready()
  return { app, service, row, path: `/sftp/7/transfers/${row.id}` }
}
describe('additive transfer HTTP contract with controlled authenticated identity', () => {
  it('validates admission input and keeps internal ownership data private', async () => {
    const s = await fixture()
    const good = await s.app.inject({ method: 'POST', url: '/sftp/7/transfers', headers: { 'idempotency-key': randomUUID() }, payload: { directory: '/home/test', name: 'a', size: 1 } })
    expect(good.statusCode).toBe(201); expect(good.json<unknown>()).toMatchObject({ transferId: s.row.id, sameSession: true })
    expect(good.body).not.toContain('authBinding'); expect(good.body).not.toContain('markerHash')
    const invalid = await s.app.inject({ method: 'POST', url: '/sftp/7/transfers', headers: { 'idempotency-key': randomUUID() }, payload: { directory: '/home/test', name: 'a', size: 33554433 } })
    expect(invalid.statusCode).toBe(400); expect(s.service.create).toHaveBeenCalledTimes(1)
    s.service.get.mockResolvedValue({ ...s.row, authBinding: 'different-session' })
    expect((await s.app.inject(s.path)).json<unknown>()).toMatchObject({ sameSession: false, actions: { send: false, resume: false, publish: false, cancel: false, cleanup: false, inspect: false } })
  })
  it('supports bounded binary chunks and rejects excess before calling the engine', async () => {
    const s = await fixture(), url = `${s.path}/chunks/0?revision=0&offset=0&hash=${transferDigest('x')}`
    expect((await s.app.inject({ method: 'PUT', url, headers: { 'content-type': 'application/octet-stream' }, payload: Buffer.from('x') })).statusCode).toBe(200)
    expect(s.service.receiveChunk).toHaveBeenCalledWith(7, s.row.id, 0, 0, 0, transferDigest('x'), Buffer.from('x'))
    expect((await s.app.inject({ method: 'PUT', url, headers: { 'content-type': 'application/octet-stream' }, payload: Buffer.alloc(1048577) })).statusCode).toBe(413)
    expect(s.service.receiveChunk).toHaveBeenCalledTimes(1)
    expect((await s.app.inject(`${s.path}/chunks`)).json<unknown>()).toEqual({ chunks: [], chunkBytes: 1048576 })
  })
  it('passes the multipart stream to the admitted engine without whole-file conversion', async () => {
    const s = await fixture(), boundary = 'bounded-sftp-test'
    const payload = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a"\r\nContent-Type: application/octet-stream\r\n\r\nx\r\n--${boundary}--\r\n`
    expect((await s.app.inject({ method: 'PUT', url: `${s.path}/content?revision=0`, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` }, payload })).statusCode).toBe(200)
  })
  it('keeps publication, cancellation, finalization and cleanup explicit', async () => {
    const s = await fixture()
    for (const action of ['prepare', 'finish', 'publish', 'cancel', 'cleanup', 'reconcile']) {
      const response = await s.app.inject({ method: 'POST', url: `${s.path}/${action}`, payload: { revision: 0, ...(action === 'publish' ? { name: 'b', conflictPolicy: 'keep-both' } : {}) } })
      expect(response.statusCode).toBe(200)
    }
    expect(s.service.publish).toHaveBeenCalledWith(7, s.row.id, 0, 'b', true)
    s.service.cancel.mockResolvedValue({ ...s.row, state: 'receiving', cancelRequested: true })
    expect((await s.app.inject({ method: 'POST', url: `${s.path}/cancel`, payload: { revision: 0 } })).statusCode).toBe(202)
  })
  it('validates audit period and delegates list/detail under authenticated scope', async () => {
    const app = Fastify(); apps.push(app)
    const list = vi.fn().mockResolvedValue({ data: [], nextCursor: null }), detail = vi.fn().mockResolvedValue({ id: '1' })
    await app.register(instance => sftpAuditRoutes(instance, { list, detail } as unknown as SftpAuditService), { prefix: '/sftp' })
    expect((await app.inject('/sftp/audit?hostId=7')).statusCode).toBe(200)
    expect(list).toHaveBeenCalledWith(principal, { hostId: 7 })
    expect((await app.inject('/sftp/audit/legacy/1')).statusCode).toBe(200)
    expect((await app.inject('/sftp/audit?from=2026-12-05T00:00:00Z&to=2026-12-04T00:00:00Z')).statusCode).toBe(422)
  })
})
