/** NA-0226 — repository contracts with a mocked Prisma client (the MySQL behaviour is in user-device.mysql.test.ts). */
import { describe, expect, it, vi } from 'vitest'
import { Prisma, type PrismaClient } from '@prisma/client'
import { DEFAULT_RETENTION_DAYS, UserDeviceRepository } from './user-device.repository.js'

const NOW = new Date('2026-12-20T12:00:00Z')
const SINCE = new Date('2026-11-20T00:00:00Z')

function setup() {
  const userDevice = {
    update: vi.fn().mockResolvedValue({ id: 5 }), findUnique: vi.fn().mockResolvedValue(null), count: vi.fn().mockResolvedValue(0),
    create: vi.fn().mockResolvedValue({ id: 9 }), findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue(null),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }), deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
  }
  const tenantDevicePolicy = { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn().mockResolvedValue({}) }
  const db = { userDevice, tenantDevicePolicy, $queryRaw: vi.fn().mockResolvedValue([]), $executeRaw: vi.fn().mockResolvedValue(3) }
  return { db, repo: new UserDeviceRepository(db as unknown as PrismaClient) }
}
const input = { tenantId: 7, userId: 41, deviceHash: 'h'.repeat(64), browser: 'Firefox 140', os: 'Linux', ip: '198.51.100.7', authMethod: 'local' }
type Arg = { where?: unknown; data: Record<string, unknown>; take?: number }
const arg = (fn: { mock: { calls: unknown[][] } }, index = 0): Arg => fn.mock.calls[index]![0] as Arg
const sqlText = (call: unknown[]): string => (call[0] as Prisma.Sql).sql
const sqlValues = (call: unknown[]): unknown[] => (call[0] as Prisma.Sql).values

describe('UserDeviceRepository.touch', () => {
  it('creates an unknown browser, flags the first device of the user and stores the replacement hash', async () => {
    const { db, repo } = setup()
    expect(await repo.touch({ ...input, newDeviceHash: 'n'.repeat(64) }, NOW)).toEqual({ id: 9, isNew: true, firstForUser: true })
    expect(arg(db.userDevice.create).data).toMatchObject({ deviceHash: 'n'.repeat(64), firstIp: input.ip, firstSeenAt: NOW })
    db.userDevice.count.mockResolvedValueOnce(2)
    expect(await repo.touch(input, NOW)).toEqual({ id: 9, isNew: true, firstForUser: false })
    expect(arg(db.userDevice.create, 1).data.deviceHash).toBe(input.deviceHash)
  })
  it('updates a known browser of the same tenant, keeping the summary when the new one is empty', async () => {
    const { db, repo } = setup()
    db.userDevice.findUnique.mockResolvedValue({ id: 5, tenantId: 7 })
    expect(await repo.touch({ ...input, browser: null, os: null }, NOW)).toEqual({ id: 5, isNew: false, firstForUser: false })
    const data = arg(db.userDevice.update, 0).data
    expect(data).toMatchObject({ lastSeenAt: NOW, lastIp: input.ip, loginCount: { increment: 1 } })
    expect(data).not.toHaveProperty('browser'); expect(data).not.toHaveProperty('os')
    await repo.touch(input, NOW)
    expect(arg(db.userDevice.update, 1).data).toMatchObject({ browser: 'Firefox 140', os: 'Linux' })
  })
  it('never mixes rows across tenants', async () => {
    const { db, repo } = setup()
    db.userDevice.findUnique.mockResolvedValue({ id: 5, tenantId: 8 })
    await expect(repo.touch(input, NOW)).rejects.toThrow('device tenant mismatch')
    expect(db.userDevice.update).not.toHaveBeenCalled()
  })
  it('falls back to an update on a concurrent first login and rethrows other errors', async () => {
    const { db, repo } = setup()
    db.userDevice.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }))
    expect(await repo.touch(input, NOW)).toEqual({ id: 5, isNew: false, firstForUser: false })
    db.userDevice.create.mockRejectedValueOnce(new Error('db down'))
    await expect(repo.touch(input, NOW)).rejects.toThrow('db down')
  })
})

describe('UserDeviceRepository owner-scoped operations', () => {
  it('scopes every read and write to the tenant and owner', async () => {
    const { db, repo } = setup()
    await repo.markAlerted(5)
    expect(db.userDevice.update).toHaveBeenCalledWith({ where: { id: 5 }, data: { alerted: true } })
    await repo.listForUser(7, 41); await repo.findForUser(7, 41, 5); await repo.findInTenant(7, 5); await repo.pendingAlerts(7, 41, SINCE)
    expect(arg(db.userDevice.findMany, 0).where).toEqual({ tenantId: 7, userId: 41 })
    expect(db.userDevice.findFirst.mock.calls.map(call => (call[0] as Arg).where)).toEqual([{ id: 5, tenantId: 7, userId: 41 }, { id: 5, tenantId: 7 }])
    expect(arg(db.userDevice.findMany, 1)).toMatchObject({ where: { tenantId: 7, userId: 41, alerted: true, acknowledgedAt: null, firstSeenAt: { gte: SINCE } }, take: 5 })
    expect(await repo.rename(7, 41, 5, 'Notebook')).toBe(true)
    expect(await repo.acknowledge(7, 41, 5, NOW)).toBe(true)
    expect(await repo.remove(7, 41, 5)).toBe(true)
    expect(db.userDevice.updateMany.mock.calls.map(call => (call[0] as Arg).where)).toEqual([{ id: 5, tenantId: 7, userId: 41 }, { id: 5, tenantId: 7, userId: 41, acknowledgedAt: null }])
    expect(db.userDevice.deleteMany).toHaveBeenCalledWith({ where: { id: 5, tenantId: 7, userId: 41 } })
    db.userDevice.updateMany.mockResolvedValue({ count: 0 }); db.userDevice.deleteMany.mockResolvedValue({ count: 0 })
    expect(await repo.rename(7, 99, 5, null)).toBe(false)
    expect(await repo.remove(7, 99, 5)).toBe(false)
  })
  it('marks the last use only after the interval, with or without an IP', async () => {
    const { db, repo } = setup()
    expect(await repo.markSeen(7, 41, 5, '198.51.100.8', NOW, 3_600_000)).toBe(true)
    expect(arg(db.userDevice.updateMany, 0)).toEqual({
      where: { id: 5, tenantId: 7, userId: 41, lastSeenAt: { lt: new Date(NOW.getTime() - 3_600_000) } },
      data: { lastSeenAt: NOW, lastIp: '198.51.100.8' },
    })
    db.userDevice.updateMany.mockResolvedValueOnce({ count: 0 })
    expect(await repo.markSeen(7, 41, 5, null, NOW, 3_600_000)).toBe(false)
    expect(arg(db.userDevice.updateMany, 1).data).toEqual({ lastSeenAt: NOW })
  })
})

describe('UserDeviceRepository policy and retention', () => {
  it('returns the default policy, the stored one, and saves through an upsert', async () => {
    const { db, repo } = setup()
    expect(await repo.policy(7)).toEqual({ retentionDays: DEFAULT_RETENTION_DAYS, newDeviceAlertEnabled: true })
    db.tenantDevicePolicy.findUnique.mockResolvedValue({ tenantId: 7, retentionDays: 30, newDeviceAlertEnabled: false })
    expect(await repo.savePolicy(7, { retentionDays: 30, newDeviceAlertEnabled: false })).toEqual({ retentionDays: 30, newDeviceAlertEnabled: false })
    expect(db.tenantDevicePolicy.upsert).toHaveBeenCalledWith({ where: { tenantId: 7 }, create: { tenantId: 7, retentionDays: 30, newDeviceAlertEnabled: false }, update: { retentionDays: 30, newDeviceAlertEnabled: false } })
  })
  it('purges with the tenant retention or the default', async () => {
    const { db, repo } = setup()
    expect(await repo.purgeExpired()).toBe(3)
    expect(sqlText(db.$executeRaw.mock.calls[0]!)).toContain('COALESCE(p.retention_days, ?)')
    expect(sqlValues(db.$executeRaw.mock.calls[0]!)).toEqual([DEFAULT_RETENTION_DAYS])
  })
})

describe('UserDeviceRepository reports', () => {
  it('builds the tenant report with parameterised filters and escaped search', async () => {
    const { db, repo } = setup()
    db.$queryRaw.mockResolvedValueOnce([{ deviceId: 5n, userId: 41n, loginCount: 3n, userName: 'Ana' }]).mockResolvedValueOnce([{ total: 12n }])
    const result = await repo.report(7, { since: SINCE, search: '50%_a\\b', authMethod: 'oidc', onlyNew: true, page: 2, limit: 10 })
    expect(result).toEqual({ rows: [{ deviceId: 5, userId: 41, loginCount: 3, userName: 'Ana' }], total: 12 })
    const [list, count] = db.$queryRaw.mock.calls
    expect(sqlText(list!)).toContain('d.first_seen_at >= ?')
    expect(sqlText(list!)).toContain('d.last_auth_method = ?')
    expect(sqlValues(list!)).toEqual(expect.arrayContaining([7, SINCE, 'oidc', '%50\\%\\_a\\\\b%', 10, 10]))
    expect(sqlText(count!)).toContain('COUNT(*)')
  })
  it('uses the last use without optional filters and tolerates an empty count', async () => {
    const { db, repo } = setup()
    db.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    expect(await repo.report(7, { since: SINCE, onlyNew: false, page: 1, limit: 25 })).toEqual({ rows: [], total: 0 })
    const text = sqlText(db.$queryRaw.mock.calls[0]!)
    expect(text).toContain('d.last_seen_at >= ?')
    expect(text).not.toContain('LIKE'); expect(text).not.toContain('d.last_auth_method = ?')
  })
  it('summarises the tenant numbers, defaulting missing values to zero', async () => {
    const { db, repo } = setup()
    db.$queryRaw.mockResolvedValueOnce([{ usersWithDevices: 2n, activeDevices: 3, newDevices: null, usersWithManyDevices: 1n }])
    expect(await repo.reportSummary(7, SINCE)).toEqual({ usersWithDevices: 2, activeDevices: 3, newDevices: 0, usersWithManyDevices: 1 })
    db.$queryRaw.mockResolvedValueOnce([])
    expect(await repo.reportSummary(7, SINCE)).toEqual({ usersWithDevices: 0, activeDevices: 0, newDevices: 0, usersWithManyDevices: 0 })
  })
  it('counts active extensions only for the given users', async () => {
    const { db, repo } = setup()
    expect(await repo.extensionCounts(7, [])).toEqual(new Map())
    expect(db.$queryRaw).not.toHaveBeenCalled()
    db.$queryRaw.mockResolvedValueOnce([{ userId: 41, total: 2n }])
    expect(await repo.extensionCounts(7, [41, 42])).toEqual(new Map([[41, 2]]))
    expect(sqlValues(db.$queryRaw.mock.calls[0]!)).toEqual([7, 41, 42])
  })
  it('gives the platform numbers per tenant and per day, without personal data', async () => {
    const { db, repo } = setup()
    db.$queryRaw
      .mockResolvedValueOnce([{ tenantId: 7n, tenantName: null, usersWithDevices: 1n, activeDevices: 2n, newDevices: 0n, usersWithManyDevices: null }])
      .mockResolvedValueOnce([{ day: new Date('2026-12-19T00:00:00Z'), total: 3n }, { day: '2026-12-20', total: 1 }])
    expect(await repo.platformSummary(SINCE)).toEqual({
      tenants: [{ tenantId: 7, tenantName: '', usersWithDevices: 1, activeDevices: 2, newDevices: 0, usersWithManyDevices: 0 }],
      newPerDay: [{ day: '2026-12-19', total: 3 }, { day: '2026-12-20', total: 1 }],
    })
    expect(sqlText(db.$queryRaw.mock.calls[0]!)).not.toMatch(/last_ip|browser|email/)
  })
})
