import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import type { JwtPayload } from '../../shared/guards.js'
import type { SftpService } from './sftp.service.js'
import { SftpAuditService } from './sftp-audit.service.js'

const user = { sub: '2', tenantId: 3, role: 'admin' } as JwtPayload
const row = (id = '1', payload: unknown = { action: 'download', success: true, path: '/private/a' }) => ({ id, source: 'legacy', actorId: 2, hostId: 7, timestamp: new Date('2026-12-04T12:00:00Z'), payload })
function fixture() {
  const db = { $queryRaw: vi.fn<(...args: unknown[]) => Promise<unknown[]>>(), user: { findFirst: vi.fn<() => Promise<{ name: string } | null>>() }, host: { findFirst: vi.fn<() => Promise<{ name: string } | null>>() } }
  db.$queryRaw.mockResolvedValue([row()]); db.user.findFirst.mockResolvedValue({ name: 'Actor atual' }); db.host.findFirst.mockResolvedValue({ name: 'Host atual' })
  const authorizeTransferHost = vi.fn<(hostId: number, actorId: number, tenantId: number, role: string) => Promise<void>>().mockResolvedValue(undefined)
  return { db, authorizeTransferHost, service: new SftpAuditService(db as unknown as PrismaClient, { authorizeTransferHost } as unknown as SftpService, 'test-cursor-secret') }
}
beforeEach(() => vi.restoreAllMocks())
describe('historical SFTP audit authorization and cursors', () => {
  it('keeps summary compact and exposes only authorized allowlisted details', async () => {
    const s = fixture()
    s.db.$queryRaw.mockResolvedValue([row('1', { action: 'writeFile', success: false, path: '/a', destinationPath: '/b', errorMessage: 'failed', token: 'secret', tempPath: '/private' })])
    const list = await s.service.list(user, {})
    expect(list.data[0]).toMatchObject({ actorNameCurrent: 'Actor atual', hostNameCurrent: 'Host atual', path: '/a', result: 'failure_recorded' })
    expect(list.data[0]).not.toHaveProperty('fields')
    expect((await s.service.detail(user, 'legacy', '1')).fields).toEqual({ action: 'writeFile', success: false, path: '/a', destinationPath: '/b', errorMessage: 'failed' })
  })
  it('redacts resource details when current source access is revoked', async () => {
    const s = fixture(); s.authorizeTransferHost.mockRejectedValue(new Error('revoked')); s.db.user.findFirst.mockResolvedValue(null)
    expect(await s.service.detail(user, 'legacy', '1')).toMatchObject({ actorId: 2, actorNameCurrent: null, hostId: 7, hostNameCurrent: null, path: null, fields: {}, detailsAllowed: false })
    expect(s.db.host.findFirst).not.toHaveBeenCalled()
  })
  it('redacts destination context independently and preserves permitted source context', async () => {
    const s = fixture(); s.db.$queryRaw.mockResolvedValue([row('1', { action: 'copyToHost', success: false, path: '/source', destinationHostId: 8, destinationPath: '/secret', destinationUsername: 'hidden', errorMessage: 'hidden path', diffPreviewMasked: 'hidden' })])
    s.authorizeTransferHost.mockImplementation(hostId => hostId === 8 ? Promise.reject(new Error('revoked')) : Promise.resolve())
    expect((await s.service.detail(user, 'legacy', '1')).fields).toEqual({ action: 'copyToHost', success: false, path: '/source', destinationHostId: 8 })
  })
  it('binds a cursor to filters, actor and tenant, and rejects tampering and expiration', async () => {
    const s = fixture(); s.db.$queryRaw.mockResolvedValue(Array.from({ length: 21 }, (_, i) => row(String(i))))
    const filters = { actorId: 2, hostId: 7, source: 'legacy' as const, from: '2026-12-01T00:00:00Z', to: '2026-12-04T13:00:00Z' }
    const first = await s.service.list(user, filters)
    expect(first.data).toHaveLength(20); expect(first.nextCursor).toBeTypeOf('string')
    const cursor = first.nextCursor!
    expect((await s.service.list(user, { ...filters, cursor })).upper).toBe(first.upper)
    for (const invalid of [cursor + 'x', 'bad', 'x'.repeat(2049)]) await expect(s.service.list(user, { ...filters, cursor: invalid })).rejects.toMatchObject({ code: 'SFTP_AUDIT_CURSOR_INVALID' })
    await expect(s.service.list({ ...user, tenantId: 4 }, { ...filters, cursor })).rejects.toMatchObject({ code: 'SFTP_AUDIT_CURSOR_INVALID' })
    await expect(s.service.list(user, { ...filters, hostId: 8, cursor })).rejects.toMatchObject({ code: 'SFTP_AUDIT_CURSOR_INVALID' })
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 16 * 60_000)
    await expect(s.service.list(user, { ...filters, cursor })).rejects.toMatchObject({ code: 'SFTP_AUDIT_CURSOR_INVALID' })
  })
  it('returns an empty page and refuses a detail outside historical scope', async () => {
    const s = fixture(); s.db.$queryRaw.mockResolvedValue([])
    expect(await s.service.list(user, {})).toMatchObject({ data: [], nextCursor: null, historicalScope: 'recorded-tenant-only' })
    await expect(s.service.detail(user, 'legacy', '1')).rejects.toMatchObject({ statusCode: 404 })
  })
})
