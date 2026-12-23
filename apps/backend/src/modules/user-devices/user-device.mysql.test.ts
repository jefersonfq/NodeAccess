import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { UserDeviceRepository } from './user-device.repository.js'
import { SessionsRepository } from '../sessions/sessions.repository.js'

/**
 * NA-0226 — repository against a disposable MySQL database with every migration applied
 * (RUN_DEVICE_MYSQL=true and DATABASE_URL pointing to that database; never a shared one).
 */
const enabled = process.env.RUN_DEVICE_MYSQL === 'true'
const DAY = 86_400_000

describe.skipIf(!enabled)('NA-0226 user devices on MySQL', () => {
  let db: PrismaClient, repo: UserDeviceRepository
  const run = randomUUID().slice(0, 8)
  const ids = { tenantA: 0, tenantB: 0, ana: 0, bia: 0, caio: 0, host: 0 }
  const hash = (n: number) => String(n).padStart(64, String(n % 10))

  beforeAll(async () => {
    db = new PrismaClient(); repo = new UserDeviceRepository(db)
    ids.tenantA = (await db.tenant.create({ data: { name: `Devices A ${run}`, slug: `devices-a-${run}` } })).id
    ids.tenantB = (await db.tenant.create({ data: { name: `Devices B ${run}`, slug: `devices-b-${run}` } })).id
    ids.ana = (await db.user.create({ data: { name: 'Ana Devices', email: `ana-${run}@example.test`, tenantId: ids.tenantA } })).id
    ids.bia = (await db.user.create({ data: { name: 'Bia 100%_x', email: `bia-${run}@example.test`, tenantId: ids.tenantA } })).id
    ids.caio = (await db.user.create({ data: { name: 'Caio Devices', email: `caio-${run}@example.test`, tenantId: ids.tenantB } })).id
    ids.host = (await db.host.create({ data: { name: `host-${run}`, ip: '192.0.2.10', sshUser: 'root', authType: 'PASSWORD', scope: 'GLOBAL', tenantId: ids.tenantA } })).id
  })
  afterAll(async () => {
    if (!db) return
    await db.session.deleteMany({ where: { hostId: ids.host } })
    await db.authLog.deleteMany({ where: { userId: { in: [ids.ana, ids.bia, ids.caio] } } })
    await db.host.deleteMany({ where: { id: ids.host } })
    await db.user.deleteMany({ where: { id: { in: [ids.ana, ids.bia, ids.caio] } } })
    await db.tenant.deleteMany({ where: { id: { in: [ids.tenantA, ids.tenantB] } } }) // cascades devices and policies
    await db.$disconnect()
  })

  const touch = (userId: number, tenantId: number, n: number, now = new Date()) =>
    repo.touch({ tenantId, userId, deviceHash: hash(n), browser: 'Chrome', os: 'Linux', ip: '203.0.113.1', authMethod: 'local' }, now)

  it('first device, same device again and a new device; concurrent first logins stay one row', async () => {
    const first = await touch(ids.ana, ids.tenantA, 1)
    expect(first).toMatchObject({ isNew: true, firstForUser: true })
    expect(await touch(ids.ana, ids.tenantA, 1)).toEqual({ id: first.id, isNew: false, firstForUser: false })
    expect(await touch(ids.ana, ids.tenantA, 2)).toMatchObject({ isNew: true, firstForUser: false })
    const both = await Promise.all([touch(ids.ana, ids.tenantA, 3), touch(ids.ana, ids.tenantA, 3)])
    expect(both.filter(r => r.isNew)).toHaveLength(1)
    expect(new Set(both.map(r => r.id)).size).toBe(1)
    const rows = await repo.listForUser(ids.tenantA, ids.ana)
    expect(rows.find(r => r.id === first.id)?.loginCount).toBe(2)
    expect(rows.find(r => r.id === both[0]?.id)?.loginCount).toBe(2)
    expect(await repo.findForUser(ids.tenantA, ids.bia, first.id)).toBeNull()
  })

  it('applies each tenant\'s retention (default 90 days) and keeps the policy per tenant', async () => {
    const old = new Date(Date.now() - 10 * DAY)
    const a = await touch(ids.bia, ids.tenantA, 7, old)
    const b = await touch(ids.caio, ids.tenantB, 8, old)
    expect(await repo.policy(ids.tenantA)).toEqual({ retentionDays: 90, newDeviceAlertEnabled: true })
    await repo.savePolicy(ids.tenantA, { retentionDays: 7, newDeviceAlertEnabled: false })
    expect(await repo.policy(ids.tenantA)).toEqual({ retentionDays: 7, newDeviceAlertEnabled: false })
    await repo.purgeExpired()
    expect(await repo.findInTenant(ids.tenantA, a.id)).toBeNull()
    expect(await repo.findInTenant(ids.tenantB, b.id)).not.toBeNull()
    expect(await repo.listForUser(ids.tenantA, ids.ana)).toHaveLength(3)
  })

  it('reports per tenant with escaped search, new-only filter, summary and platform numbers', async () => {
    const recentNew = await touch(ids.bia, ids.tenantA, 9)
    const since = new Date(Date.now() - 30 * DAY)
    const all = await repo.report(ids.tenantA, { since, onlyNew: false, page: 1, limit: 50 })
    expect(all.total).toBe(4)
    expect(all.rows.every(r => r.userEmail.endsWith('@example.test'))).toBe(true)
    expect(JSON.stringify(all)).not.toContain(hash(1))
    const escaped = await repo.report(ids.tenantA, { since, onlyNew: false, page: 1, limit: 50, search: '100%_' })
    expect(escaped.rows.map(r => r.deviceId)).toEqual([recentNew.id])
    // "_" is a literal: unescaped, "A_a" would match "Ana".
    expect((await repo.report(ids.tenantA, { since, onlyNew: false, page: 1, limit: 50, search: 'A_a' })).total).toBe(0)
    expect((await repo.report(ids.tenantA, { since, onlyNew: false, page: 1, limit: 50, authMethod: 'ldap' })).total).toBe(0)
    const summary = await repo.reportSummary(ids.tenantA, since)
    expect(summary).toEqual({ usersWithDevices: 2, activeDevices: 4, newDevices: 4, usersWithManyDevices: 0 })
    const platform = await repo.platformSummary(since)
    const tenantA = platform.tenants.find(t => t.tenantId === ids.tenantA)
    expect(tenantA).toMatchObject({ usersWithDevices: 2, activeDevices: 4, newDevices: 4 })
    expect(Object.keys(tenantA!).sort()).toEqual(['activeDevices', 'newDevices', 'tenantId', 'tenantName', 'usersWithDevices', 'usersWithManyDevices'])
    expect(platform.newPerDay.reduce((n, d) => n + d.total, 0)).toBeGreaterThanOrEqual(5)
    expect((await repo.extensionCounts(ids.tenantA, [ids.ana])).get(ids.ana) ?? 0).toBe(0)
  })

  it('marks the last use on refresh at most once per interval and only for the owner', async () => {
    const [device] = await repo.listForUser(ids.tenantA, ids.ana)
    const later = new Date(device!.lastSeenAt.getTime() + 2 * 3_600_000)
    expect(await repo.markSeen(ids.tenantA, ids.bia, device!.id, '192.0.2.77', later, 3_600_000)).toBe(false)
    expect(await repo.markSeen(ids.tenantB, ids.ana, device!.id, '192.0.2.77', later, 3_600_000)).toBe(false)
    expect(await repo.markSeen(ids.tenantA, ids.ana, device!.id, '192.0.2.77', later, 3_600_000)).toBe(true)
    expect(await repo.markSeen(ids.tenantA, ids.ana, device!.id, '192.0.2.78', new Date(later.getTime() + 60_000), 3_600_000)).toBe(false)
    const [after] = await repo.listForUser(ids.tenantA, ids.ana)
    expect(after!.lastSeenAt.getTime()).toBe(later.getTime())
    expect(after!.lastIp).toBe('192.0.2.77')
  })
  it('alert flags, acknowledgement, rename and removal are scoped to the owner', async () => {
    const [device] = await repo.listForUser(ids.tenantA, ids.ana)
    await repo.markAlerted(device!.id)
    expect((await repo.pendingAlerts(ids.tenantA, ids.ana, new Date(Date.now() - 7 * DAY))).map(d => d.id)).toEqual([device!.id])
    expect(await repo.acknowledge(ids.tenantA, ids.bia, device!.id)).toBe(false)
    expect(await repo.acknowledge(ids.tenantA, ids.ana, device!.id)).toBe(true)
    expect(await repo.pendingAlerts(ids.tenantA, ids.ana, new Date(Date.now() - 7 * DAY))).toEqual([])
    expect(await repo.rename(ids.tenantB, ids.ana, device!.id, 'x')).toBe(false)
    expect(await repo.rename(ids.tenantA, ids.ana, device!.id, 'Notebook')).toBe(true)
    expect(await repo.remove(ids.tenantA, ids.bia, device!.id)).toBe(false)
    expect(await repo.remove(ids.tenantA, ids.ana, device!.id)).toBe(true)
  })

  it('stores NEW_DEVICE_LOGIN and finds active terminals by login session reference', async () => {
    await db.authLog.create({ data: { userId: ids.ana, eventType: 'NEW_DEVICE_LOGIN', success: true } })
    const ref = 'a'.repeat(32), other = 'b'.repeat(32)
    const mk = (loginSessionRef: string | null, active = true) => db.session.create({ data: { userId: ids.ana, hostId: ids.host, active, loginSessionRef } })
    const s1 = await mk(ref), s2 = await mk(other); await mk(ref, false); await mk(null)
    const sessions = new SessionsRepository(db)
    expect((await sessions.findActiveByLoginSessionRefs(ids.tenantA, ids.ana, [ref])).map(s => Number(s.id))).toEqual([s1.id])
    expect((await sessions.findActiveByLoginSessionRefs(ids.tenantA, ids.ana, [ref, other])).map(s => Number(s.id)).sort()).toEqual([s1.id, s2.id].sort())
    expect(await sessions.findActiveByLoginSessionRefs(ids.tenantB, ids.ana, [ref])).toEqual([])
    expect(await sessions.findActiveByLoginSessionRefs(ids.tenantA, ids.ana, [])).toEqual([])
  })
})
