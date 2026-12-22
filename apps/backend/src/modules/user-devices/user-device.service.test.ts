import { describe, expect, it, vi } from 'vitest'
import type { LoginSessionRecord, LoginSessionRegistry, LoginSessionView } from '../auth/login-session.registry.js'
import type { UserDeviceRepository, UserDeviceRow } from './user-device.repository.js'
import { UserDeviceService } from './user-device.service.js'

const NOW = Date.parse('2026-12-20T12:00:00Z')
const device = (id: number, over: Partial<UserDeviceRow> = {}): UserDeviceRow => ({
  id, tenantId: 7, userId: 41, browser: 'Chrome', os: 'Windows', label: null, firstIp: '203.0.113.1', lastIp: '203.0.113.2',
  lastAuthMethod: 'local', loginCount: 3, firstSeenAt: new Date(NOW - 1000), lastSeenAt: new Date(NOW), acknowledgedAt: null, alerted: false, ...over,
})
const session = (ref: string, deviceId: number | null, current = false): LoginSessionView => ({
  ref, authMethod: 'local', ip: '203.0.113.9', lastIp: null, userAgent: 'ua', createdAt: 1, lastSeenAt: 2, current, deviceId,
})
const record = (deviceId: number | null): LoginSessionRecord => ({
  userId: 41, tenantId: 7, authMethod: 'local', ip: '203.0.113.9', lastIp: '198.51.100.1', userAgent: 'ua', createdAt: 1, lastSeenAt: 2, deviceId,
})
const flush = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

function setup(over: { touch?: { id: number; isNew: boolean; firstForUser: boolean }; alert?: boolean; transport?: boolean } = {}) {
  const repo = {
    touch: vi.fn().mockResolvedValue(over.touch ?? { id: 5, isNew: false, firstForUser: false }),
    markAlerted: vi.fn().mockResolvedValue(undefined), markSeen: vi.fn().mockResolvedValue(true),
    policy: vi.fn().mockResolvedValue({ retentionDays: 90, newDeviceAlertEnabled: over.alert ?? true }),
    savePolicy: vi.fn((_t: number, p: unknown) => Promise.resolve(p)),
    listForUser: vi.fn().mockResolvedValue([device(5), device(6, { label: 'Notebook' })]),
    findForUser: vi.fn((_t: number, userId: number, id: number) => Promise.resolve(userId === 41 && [5, 6].includes(id) ? device(id) : null)),
    findInTenant: vi.fn((tenantId: number, id: number) => Promise.resolve(tenantId === 7 && id === 6 ? device(6) : null)),
    rename: vi.fn().mockResolvedValue(true), acknowledge: vi.fn().mockResolvedValue(true), remove: vi.fn().mockResolvedValue(true),
    pendingAlerts: vi.fn().mockResolvedValue([device(5, { alerted: true }), device(6, { alerted: true })]),
    report: vi.fn().mockResolvedValue({ total: 1, rows: [{ deviceId: 6, userId: 41, userName: 'Ana', userEmail: 'ana@example.test', browser: 'Firefox', os: 'Linux', label: null,
      firstSeenAt: new Date(NOW - 2 * 86_400_000), lastSeenAt: new Date(NOW), lastIp: '203.0.113.2', lastAuthMethod: 'ldap', loginCount: 2 }] }),
    reportSummary: vi.fn().mockResolvedValue({ usersWithDevices: 1, activeDevices: 2, newDevices: 1, usersWithManyDevices: 0 }),
    extensionCounts: vi.fn().mockResolvedValue(new Map([[41, 1]])),
    platformSummary: vi.fn().mockResolvedValue({ tenants: [{ tenantId: 7, tenantName: 'Acme', usersWithDevices: 1, activeDevices: 2, newDevices: 1, usersWithManyDevices: 0 }], newPerDay: [] }),
    purgeExpired: vi.fn().mockResolvedValue(2),
  }
  const registry = {
    list: vi.fn().mockResolvedValue([session('a'.repeat(32), 5, true), session('b'.repeat(32), 6), session('c'.repeat(32), null)]),
    revoke: vi.fn().mockResolvedValue({ state: 'revoked', record: record(6) }),
    revokeWhere: vi.fn((_t: number, _u: number, select: (r: LoginSessionRecord) => boolean) =>
      Promise.resolve([{ ref: 'b'.repeat(32), record: record(6) }, { ref: 'c'.repeat(32), record: record(null) }].filter(e => select(e.record)))),
    deviceOf: vi.fn().mockResolvedValue(5),
    liveByDevice: vi.fn().mockResolvedValue(new Map([[6, 2]])),
  }
  const users = {
    logAdminEvent: vi.fn().mockResolvedValue(undefined), logAuthEvent: vi.fn().mockResolvedValue(undefined),
    findByIdInTenant: vi.fn((id: number, tenantId: number) => Promise.resolve(id === 41 && tenantId === 7 ? { deletedAt: null } : null)),
  }
  const closer = { closeLoginSessions: vi.fn().mockResolvedValue(1) }
  const mailer = { getTransportConfig: vi.fn().mockResolvedValue(over.transport === false ? null : { host: 'smtp' }), send: vi.fn().mockResolvedValue(undefined) }
  const service = new UserDeviceService(repo as unknown as UserDeviceRepository, registry as unknown as LoginSessionRegistry, users, closer, mailer, () => NOW)
  return { repo, registry, users, closer, mailer, service }
}
const login = (device = { token: 'T'.repeat(43), fresh: true } as { token: string; fresh: boolean; recognized?: boolean }) =>
  ({ tenantId: 7, userId: 41, email: 'ana@example.test', authMethod: 'local' as const, ip: '203.0.113.50', userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36', device })

describe('NA-0226 device recognition at login', () => {
  it('records the device by hash only and marks the request so the cookie is (re)issued', async () => {
    const { service, repo, users } = setup()
    const input = login()
    expect(await service.recognize(input)).toBe(5)
    expect(input.device.recognized).toBe(true)
    const touched = repo.touch.mock.calls[0]![0] as Record<string, unknown>
    expect(touched).toMatchObject({ tenantId: 7, userId: 41, browser: 'Chrome', os: 'Windows', ip: '203.0.113.50', authMethod: 'local' })
    expect(touched.deviceHash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(touched)).not.toContain(input.device.token)
    await flush()
    expect(users.logAuthEvent).not.toHaveBeenCalled()
  })
  it('replaces a presented cookie the user does not know, and keeps a known one', async () => {
    const unknown = setup({ touch: { id: 9, isNew: true, firstForUser: true } })
    const presented = 'P'.repeat(43)
    const input = login({ token: presented, fresh: false })
    await unknown.service.recognize(input)
    const touched = unknown.repo.touch.mock.calls[0]![0] as { deviceHash: string; newDeviceHash?: string }
    expect(touched.newDeviceHash).toMatch(/^[0-9a-f]{64}$/)
    expect(touched.newDeviceHash).not.toBe(touched.deviceHash)
    expect(input.device.token).not.toBe(presented)
    expect(input.device.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const known = setup()
    const again = login({ token: presented, fresh: false })
    await known.service.recognize(again)
    expect(again.device.token).toBe(presented)
  })
  it('records the last use on refresh with an hourly limit, and skips sessions without a device', async () => {
    const { service, repo, registry } = setup()
    await service.seen({ tenantId: 7, userId: 41, jti: 'j1', ip: '198.51.100.7' })
    expect(registry.deviceOf).toHaveBeenCalledWith('j1')
    expect(repo.markSeen).toHaveBeenCalledWith(7, 41, 5, '198.51.100.7', new Date(NOW), 60 * 60 * 1000)
    registry.deviceOf.mockResolvedValueOnce(null)
    await service.seen({ tenantId: 7, userId: 41, jti: 'j2' })
    expect(repo.markSeen).toHaveBeenCalledTimes(1)
  })
  it('does not alert on the first device of a user', async () => {
    const { service, users, mailer } = setup({ touch: { id: 5, isNew: true, firstForUser: true } })
    await service.recognize(login()); await flush()
    expect(users.logAuthEvent).not.toHaveBeenCalled(); expect(mailer.send).not.toHaveBeenCalled()
  })
  it('alerts on a new device: auth log, portal flag and an e-mail without links', async () => {
    const { service, users, mailer, repo } = setup({ touch: { id: 9, isNew: true, firstForUser: false } })
    await service.recognize(login()); await flush()
    expect(repo.markAlerted).toHaveBeenCalledWith(9)
    expect(users.logAuthEvent).toHaveBeenCalledWith(expect.objectContaining({ userId: 41, eventType: 'NEW_DEVICE_LOGIN', ip: '203.0.113.50', success: true }))
    const mail = mailer.send.mock.calls[0]![1] as { to: string; subject: string; text: string }
    expect(mail.to).toBe('ana@example.test')
    expect(mail.text).toContain('Chrome · Windows'); expect(mail.text).toContain('203.0.113.50')
    expect(mail.text).not.toMatch(/https?:\/\//)
  })
  it('respects the tenant switch and survives e-mail failures without blocking the login', async () => {
    const off = setup({ touch: { id: 9, isNew: true, firstForUser: false }, alert: false })
    await off.service.recognize(login()); await flush()
    expect(off.repo.markAlerted).not.toHaveBeenCalled(); expect(off.mailer.send).not.toHaveBeenCalled()

    const failing = setup({ touch: { id: 9, isNew: true, firstForUser: false } })
    failing.mailer.send.mockRejectedValue(new Error('smtp down'))
    await expect(failing.service.recognize(login())).resolves.toBe(9)
    await flush()
    expect(failing.users.logAuthEvent).toHaveBeenCalled()

    const noMail = setup({ touch: { id: 9, isNew: true, firstForUser: false }, transport: false })
    await noMail.service.recognize(login()); await flush()
    expect(noMail.mailer.send).not.toHaveBeenCalled(); expect(noMail.users.logAuthEvent).toHaveBeenCalled()
  })
})

describe('NA-0226 profile devices', () => {
  it('groups live sessions under their device, marks the current one and lists sessions without a known device apart', async () => {
    const { service } = setup()
    const mine = await service.mine(7, 41, 'sid')
    expect(mine.currentDeviceId).toBe(5)
    expect(mine.devices.map(d => [d.id, d.current, d.sessions.length])).toEqual([[5, true, 1], [6, false, 1]])
    expect(mine.otherSessions.map(s => s.ref)).toEqual(['c'.repeat(32)])
    expect(JSON.stringify(mine)).not.toMatch(/deviceHash|device_hash/)
  })
  it('disconnects one own session and closes its terminals; refuses missing and current sessions', async () => {
    const { service, registry, closer, users } = setup()
    await service.revokeOwnSession(7, 41, 'b'.repeat(32), 'sid')
    expect(closer.closeLoginSessions).toHaveBeenCalledWith(7, 41, ['b'.repeat(32)])
    expect(users.logAdminEvent).toHaveBeenCalledWith(expect.objectContaining({ adminId: 41, action: 'LOGIN_SESSION_REVOKED_SELF', targetId: 41 }))
    registry.revoke.mockResolvedValueOnce({ state: 'missing' })
    await expect(service.revokeOwnSession(7, 41, 'f'.repeat(32), 'sid')).rejects.toMatchObject({ statusCode: 404 })
    registry.revoke.mockResolvedValueOnce({ state: 'current' })
    await expect(service.revokeOwnSession(7, 41, 'a'.repeat(32), 'sid')).rejects.toMatchObject({ statusCode: 409 })
  })
  it('disconnects the other sessions keeping the current one', async () => {
    const { service, registry, closer } = setup()
    expect(await service.revokeOtherSessions(7, 41, 'sid')).toEqual({ revoked: 2 })
    expect(registry.revokeWhere).toHaveBeenCalledWith(7, 41, expect.any(Function), 'sid')
    expect(closer.closeLoginSessions).toHaveBeenCalledWith(7, 41, ['b'.repeat(32), 'c'.repeat(32)])
    await expect(service.revokeOtherSessions(7, 41, undefined)).rejects.toMatchObject({ statusCode: 409 })
  })
  it('forgets another device (its sessions and terminals go too) but never the current one', async () => {
    const { service, repo, closer } = setup()
    expect(await service.forgetOwn(7, 41, 6, 'sid')).toEqual({ revoked: 1 })
    expect(closer.closeLoginSessions).toHaveBeenCalledWith(7, 41, ['b'.repeat(32)])
    expect(repo.remove).toHaveBeenCalledWith(7, 41, 6)
    await expect(service.forgetOwn(7, 41, 5, 'sid')).rejects.toMatchObject({ statusCode: 409 })
    await expect(service.forgetOwn(7, 41, 77, 'sid')).rejects.toMatchObject({ statusCode: 404 })
  })
  it('renames with a trimmed label (empty clears it) and refuses devices of others', async () => {
    const { service, repo } = setup()
    await service.rename(7, 41, 6, '  Notebook do trabalho  ')
    expect(repo.rename).toHaveBeenCalledWith(7, 41, 6, 'Notebook do trabalho')
    await service.rename(7, 41, 6, '   ')
    expect(repo.rename).toHaveBeenLastCalledWith(7, 41, 6, null)
    repo.rename.mockResolvedValueOnce(false)
    await expect(service.rename(7, 41, 99, 'x')).rejects.toMatchObject({ statusCode: 404 })
  })
  it('lists pending alerts except the current device and acknowledges own devices only', async () => {
    const { service, repo } = setup()
    expect((await service.pendingAlerts(7, 41, 'sid')).map(d => d.id)).toEqual([6])
    expect(repo.pendingAlerts.mock.calls[0]![2]).toEqual(new Date(NOW - 7 * 86_400_000))
    await service.acknowledge(7, 41, 6)
    expect(repo.acknowledge).toHaveBeenCalledWith(7, 41, 6, new Date(NOW))
    await expect(service.acknowledge(7, 41, 99)).rejects.toMatchObject({ statusCode: 404 })
  })
})

describe('NA-0226 admin and platform', () => {
  it('reports devices with live sessions, extensions and "new" flag; clamps the query', async () => {
    const { service, repo } = setup()
    const report = await service.report(7, { periodDays: 9999, page: 0, limit: 9999, search: '  ana ', onlyNew: true })
    const filter = repo.report.mock.calls[0]![1] as Record<string, unknown>
    expect(filter).toMatchObject({ onlyNew: true, page: 1, limit: 500, search: 'ana' })
    expect(filter.since).toEqual(new Date(NOW - 365 * 86_400_000))
    expect(report.rows[0]).toMatchObject({ deviceId: 6, activeSessions: 2, extensions: 1, isNew: true })
    expect(JSON.stringify(report)).not.toMatch(/hash/i)
  })
  it('disconnects or forgets a device of the tenant only, never the admin\'s own current device', async () => {
    const { service, closer, repo, users, registry } = setup()
    expect(await service.adminDisconnect(7, 11, 6, 'admin-sid')).toEqual({ revoked: 1 })
    expect(closer.closeLoginSessions).toHaveBeenCalledWith(7, 41, ['b'.repeat(32)])
    expect(users.logAdminEvent).toHaveBeenCalledWith(expect.objectContaining({ adminId: 11, action: 'USER_DEVICE_DISCONNECTED', targetId: 41 }))
    await expect(service.adminDisconnect(8, 11, 6)).rejects.toMatchObject({ statusCode: 404 })
    await expect(service.adminDisconnect(7, 11, 99)).rejects.toMatchObject({ statusCode: 404 })
    expect(await service.adminForget(7, 11, 6, 'admin-sid')).toEqual({ revoked: 1 })
    expect(repo.remove).toHaveBeenCalledWith(7, 41, 6)
    registry.deviceOf.mockResolvedValueOnce(6)
    await expect(service.adminForget(7, 41, 6, 'own-sid')).rejects.toMatchObject({ statusCode: 409 })
  })
  it('validates the tenant policy (7–730 days, boolean alert) and audits changes', async () => {
    const { service, users } = setup()
    await expect(service.savePolicy(7, 11, { retentionDays: 6, newDeviceAlertEnabled: true })).rejects.toMatchObject({ statusCode: 400 })
    await expect(service.savePolicy(7, 11, { retentionDays: 731, newDeviceAlertEnabled: true })).rejects.toMatchObject({ statusCode: 400 })
    await expect(service.savePolicy(7, 11, { retentionDays: 30.5, newDeviceAlertEnabled: true })).rejects.toMatchObject({ statusCode: 400 })
    await expect(service.savePolicy(7, 11, { retentionDays: 30, newDeviceAlertEnabled: 'yes' })).rejects.toMatchObject({ statusCode: 400 })
    expect(await service.savePolicy(7, 11, { retentionDays: 30, newDeviceAlertEnabled: false })).toEqual({ retentionDays: 30, newDeviceAlertEnabled: false })
    expect(users.logAdminEvent).toHaveBeenCalledWith(expect.objectContaining({ action: 'DEVICE_POLICY_UPDATED', targetType: 'Tenant', targetId: 7 }))
  })
  it('platform summary carries numbers per tenant only', async () => {
    const { service } = setup()
    const summary = await service.platformSummary(15)
    expect(summary.periodDays).toBe(15)
    expect(JSON.stringify(summary)).not.toMatch(/ip|browser|email|userName/i)
  })
  it('runs the retention purge on a timer that never keeps the process alive', async () => {
    vi.useFakeTimers()
    try {
      const { service, repo } = setup()
      service.startRetention(1000, 10)
      await vi.advanceTimersByTimeAsync(10); expect(repo.purgeExpired).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1000); expect(repo.purgeExpired).toHaveBeenCalledTimes(2)
      service.stopRetention()
    } finally { vi.useRealTimers() }
  })
})
