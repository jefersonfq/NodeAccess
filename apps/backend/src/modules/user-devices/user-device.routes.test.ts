import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureCurrentSessionReader, configureLoginSessionChecker } from '../auth/current-session.js'
import { deviceReportRoutes, devicePolicyRoutes, myDeviceRoutes, platformDeviceRoutes } from './user-device.routes.js'
import type { UserDeviceService } from './user-device.service.js'

afterEach(() => { configureCurrentSessionReader(undefined); configureLoginSessionChecker(undefined) })
const sid = '00000000-0000-4000-8000-000000000001'

function service() {
  return {
    mine: vi.fn().mockResolvedValue({ currentDeviceId: 5, devices: [], otherSessions: [] }),
    pendingAlerts: vi.fn().mockResolvedValue([]),
    revokeOwnSession: vi.fn().mockResolvedValue(undefined),
    revokeOtherSessions: vi.fn().mockResolvedValue({ revoked: 2 }),
    rename: vi.fn().mockResolvedValue(undefined),
    acknowledge: vi.fn().mockResolvedValue(undefined),
    forgetOwn: vi.fn().mockResolvedValue({ revoked: 1 }),
    report: vi.fn().mockResolvedValue({ summary: {}, rows: [], total: 0 }),
    adminDisconnect: vi.fn().mockResolvedValue({ revoked: 1 }),
    adminForget: vi.fn().mockResolvedValue({ revoked: 1 }),
    getPolicy: vi.fn().mockResolvedValue({ retentionDays: 90, newDeviceAlertEnabled: true }),
    savePolicy: vi.fn().mockResolvedValue({ retentionDays: 30, newDeviceAlertEnabled: false }),
    platformSummary: vi.fn().mockResolvedValue({ periodDays: 30, tenants: [], newPerDay: [] }),
  }
}

async function appFor(opts: { role?: 'admin' | 'user'; platform?: boolean; acting?: boolean } = {}) {
  const role = opts.role ?? 'user', platform = opts.platform ?? false
  configureCurrentSessionReader(() => Promise.resolve({ tenantId: 7, active: true, deletedAt: null, tenantActive: true, targetTenantActive: true, sessionVersion: 0,
    role: role === 'admin' ? 'ADMIN' : 'USER', isPlatformAdmin: platform, canManageHosts: true, canViewLiveSessions: true }))
  configureLoginSessionChecker(() => Promise.resolve(true))
  const s = service(), app = Fastify()
  app.decorateRequest('jwtVerify', function () {
    return Promise.resolve({ sub: '41', email: 'ana@example.test', role, isPlatformAdmin: platform, tenantId: opts.acting ? 9 : 7,
      ...(opts.acting && { platformTenantId: 7, actingTenantId: 9, impersonatedByUserId: 41 }),
      canManageHosts: true, canViewLiveSessions: true, forcePasswordChange: false, sessionVersion: 0, sid, stage: 'authenticated' })
  })
  const svc = s as unknown as UserDeviceService
  await app.register(async r => { await myDeviceRoutes(r, svc) }, { prefix: '/auth/me' })
  await app.register(async r => { await deviceReportRoutes(r, svc) }, { prefix: '/reports/devices' })
  await app.register(async r => { await devicePolicyRoutes(r, svc) }, { prefix: '/device-policy' })
  await app.register(async r => { await platformDeviceRoutes(r, svc) }, { prefix: '/platform/devices' })
  return { app, s }
}

describe('NA-0226 device routes', () => {
  it('serves the signed-in user\'s own devices and actions, always scoped by the JWT identity', async () => {
    const { app, s } = await appFor()
    try {
      expect((await app.inject({ method: 'GET', url: '/auth/me/devices' })).statusCode).toBe(200)
      expect(s.mine).toHaveBeenCalledWith(7, 41, sid)
      expect((await app.inject({ method: 'GET', url: '/auth/me/device-alerts' })).json()).toEqual({ alerts: [] })
      expect((await app.inject({ method: 'DELETE', url: `/auth/me/login-sessions/${'b'.repeat(32)}` })).statusCode).toBe(204)
      expect(s.revokeOwnSession).toHaveBeenCalledWith(7, 41, 'b'.repeat(32), sid)
      expect((await app.inject({ method: 'DELETE', url: '/auth/me/login-sessions/not-a-ref' })).statusCode).toBe(400)
      expect((await app.inject({ method: 'POST', url: '/auth/me/login-sessions/revoke-others' })).json()).toEqual({ revoked: 2 })
      expect((await app.inject({ method: 'PATCH', url: '/auth/me/devices/6', payload: { label: 'Notebook' } })).statusCode).toBe(204)
      expect(s.rename).toHaveBeenCalledWith(7, 41, 6, 'Notebook')
      expect((await app.inject({ method: 'PATCH', url: '/auth/me/devices/6', payload: { label: 'x'.repeat(61) } })).statusCode).toBe(400)
      // Extra fields are stripped by the schema, never used to pick another user.
      expect((await app.inject({ method: 'PATCH', url: '/auth/me/devices/6', payload: { label: 'x', userId: 99 } })).statusCode).toBe(204)
      expect(s.rename).toHaveBeenLastCalledWith(7, 41, 6, 'x')
      expect((await app.inject({ method: 'POST', url: '/auth/me/devices/6/acknowledge' })).statusCode).toBe(204)
      expect((await app.inject({ method: 'POST', url: '/auth/me/devices/6/forget' })).json()).toEqual({ revoked: 1 })
      expect(s.forgetOwn).toHaveBeenCalledWith(7, 41, 6, sid)
    } finally { await app.close() }
  })
  it('a platform admin acting in a tenant still manages its own sessions in its authentication tenant', async () => {
    const { app, s } = await appFor({ role: 'admin', platform: true, acting: true })
    try {
      await app.inject({ method: 'GET', url: '/auth/me/devices' })
      expect(s.mine).toHaveBeenCalledWith(7, 41, sid)
    } finally { await app.close() }
  })
  it('restricts the report and policy to tenant admins and the summary to platform admins', async () => {
    const user = await appFor()
    try {
      for (const [method, url] of [['GET', '/reports/devices'], ['POST', '/reports/devices/6/disconnect'], ['POST', '/reports/devices/6/forget'], ['GET', '/device-policy'], ['GET', '/platform/devices/summary']] as const) {
        expect((await user.app.inject({ method, url })).statusCode, url).toBe(403)
      }
      expect(user.s.report).not.toHaveBeenCalled()
    } finally { await user.app.close() }

    const admin = await appFor({ role: 'admin' })
    try {
      expect((await admin.app.inject({ method: 'GET', url: '/reports/devices?periodDays=7&onlyNew=true&search=ana' })).statusCode).toBe(200)
      expect(admin.s.report).toHaveBeenCalledWith(7, { periodDays: 7, onlyNew: true, search: 'ana' })
      // A tenantId in the query is stripped: the report always uses the admin's tenant.
      expect((await admin.app.inject({ method: 'GET', url: '/reports/devices?tenantId=8' })).statusCode).toBe(200)
      expect(admin.s.report).toHaveBeenLastCalledWith(7, {})
      expect((await admin.app.inject({ method: 'POST', url: '/reports/devices/6/disconnect' })).json()).toEqual({ revoked: 1 })
      expect(admin.s.adminDisconnect).toHaveBeenCalledWith(7, 41, 6, sid)
      expect((await admin.app.inject({ method: 'PUT', url: '/device-policy', payload: { retentionDays: 30, newDeviceAlertEnabled: false } })).json()).toEqual({ retentionDays: 30, newDeviceAlertEnabled: false })
      expect(admin.s.savePolicy).toHaveBeenCalledWith(7, 41, { retentionDays: 30, newDeviceAlertEnabled: false })
      expect((await admin.app.inject({ method: 'PUT', url: '/device-policy', payload: { retentionDays: 30 } })).statusCode).toBe(400)
      expect((await admin.app.inject({ method: 'GET', url: '/platform/devices/summary' })).statusCode).toBe(403)
    } finally { await admin.app.close() }

    const platform = await appFor({ role: 'admin', platform: true })
    try {
      expect((await platform.app.inject({ method: 'GET', url: '/platform/devices/summary?periodDays=15' })).statusCode).toBe(200)
      expect(platform.s.platformSummary).toHaveBeenCalledWith(15)
    } finally { await platform.app.close() }
  })
})
