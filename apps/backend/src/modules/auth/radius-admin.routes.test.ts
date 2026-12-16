import { configureCurrentSessionReader } from './current-session.js'
afterEach(() => configureCurrentSessionReader(undefined))
import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { radiusAdminRoutes } from './radius-admin.routes.js'
import type { RadiusAdminService } from './radius-admin.service.js'

const publicConfig = { enabled: false, source: 'database', readOnly: false, address: '127.0.0.1', port: 1812, timeoutMs: 500, hasSecret: true, recoveryReady: true, localLoginEnabled: false, ssoRequired: false, updatedAt: null, labUdpAllowed: true, secret: 'MUST_NOT_LEAK' }

async function appFor(role: 'admin' | 'user' = 'admin', authenticated = true) {
  configureCurrentSessionReader( (userId, tenantId) => Promise.resolve(userId === 11 && tenantId === 7 ? ({ tenantId: 7, active: true, deletedAt: null, tenantActive: true, targetTenantActive: true, sessionVersion: 0, role: role === 'admin' ? 'ADMIN' : 'USER', isPlatformAdmin: false, canManageHosts: true, canViewLiveSessions: true }) : null))
  const service = { getPublic: vi.fn().mockResolvedValue(publicConfig), update: vi.fn().mockResolvedValue(publicConfig), test: vi.fn().mockResolvedValue({ status: 'accepted', checkedAt: new Date().toISOString() }),
    recover: vi.fn().mockResolvedValue(publicConfig), history: vi.fn().mockResolvedValue({ entries: [] }) }
  const limiter = { check: vi.fn().mockResolvedValue(undefined) }
  const app = Fastify()
  app.decorateRequest('jwtVerify', function () {
    if (!authenticated) return Promise.reject(new Error('Invalid token'))
    return Promise.resolve({
      sub: '11', email: 'admin@example.test', role, isPlatformAdmin: false, tenantId: 7,
      canManageHosts: true, canViewLiveSessions: true, forcePasswordChange: false, stage: 'authenticated',
    })
  })
  await app.register(async (instance) => {
    await radiusAdminRoutes(instance, service as unknown as RadiusAdminService, limiter)
  })
  return { app, service, limiter }
}

describe('RADIUS administrative routes', () => {
  const requests = [
    { method: 'GET' as const, url: '/' },
    { method: 'PUT' as const, url: '/', payload: { enabled: false, address: '127.0.0.1', port: 1812, timeoutMs: 500 } },
    { method: 'POST' as const, url: '/test-authentication', payload: { username: 'synthetic', password: 'ephemeral' } },
    { method: 'POST' as const, url: '/recover', payload: { password: 'ephemeral', token: '123456' } },
    { method: 'GET' as const, url: '/history' },
  ]
  it.each(requests)('denies unauthenticated $method before service or limiter', async request => {
    const { app, service, limiter } = await appFor('admin', false)
    try {
      expect((await app.inject(request)).statusCode).toBe(401)
      expect(service.getPublic).not.toHaveBeenCalled(); expect(service.update).not.toHaveBeenCalled(); expect(service.test).not.toHaveBeenCalled(); expect(limiter.check).not.toHaveBeenCalled()
      expect(service.recover).not.toHaveBeenCalled(); expect(service.history).not.toHaveBeenCalled()
    } finally { await app.close() }
  })
  it.each(requests.slice(1))('denies nonadmin $method before mutation or probe', async request => {
    const { app, service, limiter } = await appFor('user')
    try {
      expect((await app.inject(request)).statusCode).toBe(403)
      expect(service.update).not.toHaveBeenCalled(); expect(service.test).not.toHaveBeenCalled(); expect(limiter.check).not.toHaveBeenCalled()
      expect(service.recover).not.toHaveBeenCalled(); expect(service.history).not.toHaveBeenCalled()
    } finally { await app.close() }
  })
  it('ignores forged tenant and administrator in body and query', async () => {
    const { app, service, limiter } = await appFor()
    const payload = { enabled: false, address: '127.0.0.1', port: 1812, timeoutMs: 500 }
    try {
      expect((await app.inject({ method: 'PUT', url: '/?tenantId=99', payload: { ...payload, tenantId: 99, adminId: 99 } })).statusCode).toBe(200)
      expect(service.update).toHaveBeenCalledWith(7, 11, payload)
      expect((await app.inject({ method: 'POST', url: '/test-authentication?tenantId=99', payload: { username: 'synthetic', password: 'ephemeral', tenantId: 99, identity: '99' } })).statusCode).toBe(200)
      expect(service.test).toHaveBeenCalledWith(7, 'synthetic', 'ephemeral')
      expect(limiter.check).toHaveBeenCalledWith({ action: 'radius_test', tenant: '7', identity: '11', ip: '127.0.0.1' })
    } finally { await app.close() }
  })
  it('allows admin and strips unexpected secret fields', async () => {
    const { app, service } = await appFor()
    try { const res = await app.inject({ method: 'GET', url: '/' }); expect(res.statusCode).toBe(200); expect(res.body).not.toContain('MUST_NOT_LEAK'); expect(service.getPublic).toHaveBeenCalledWith(7, 11) } finally { await app.close() }
  })
  it('scopes history and recovery to the session and strips TLS private material', async () => {
    const { app, service, limiter } = await appFor()
    service.getPublic.mockResolvedValueOnce({ ...publicConfig, tls: { serverName: 'radius.example.test', hasCaCert: true, hasClientCert: true, hasClientKey: true, clientKey: 'PRIVATE' } })
    try {
      expect((await app.inject({ method: 'GET', url: '/' })).body).not.toContain('PRIVATE')
      expect((await app.inject({ method: 'GET', url: '/history?tenantId=999' })).statusCode).toBe(200)
      expect(service.history).toHaveBeenCalledWith(7)
      expect((await app.inject({ method: 'POST', url: '/recover', payload: { password: 'ephemeral', token: '123456', tenantId: 999, adminId: 123 } })).statusCode).toBe(200)
      expect(service.recover).toHaveBeenCalledWith(7, 11, 'ephemeral', '123456')
      expect(limiter.check).toHaveBeenCalledWith({ action: 'radius_recovery', tenant: '7', identity: '11', ip: '127.0.0.1' })
      limiter.check.mockRejectedValueOnce(Object.assign(new Error('Limit'), { statusCode: 429 }))
      service.recover.mockClear()
      expect((await app.inject({ method: 'POST', url: '/recover', payload: { password: 'ephemeral', token: '123456' } })).statusCode).toBe(429)
      expect(service.recover).not.toHaveBeenCalled()
    } finally { await app.close() }
  })
  it('denies nonadmin', async () => {
    const { app, service } = await appFor('user')
    try { expect((await app.inject({ method: 'GET', url: '/' })).statusCode).toBe(403); expect(service.getPublic).not.toHaveBeenCalled() } finally { await app.close() }
  })
  it('rejects invalid config before persistence', async () => {
    const { app, service } = await appFor()
    try { expect((await app.inject({ method: 'PUT', url: '/', payload: { enabled: true } })).statusCode).toBe(400); expect(service.update).not.toHaveBeenCalled() } finally { await app.close() }
  })
  it('uses session tenant and administrator', async () => {
    const { app, service } = await appFor(); const payload = { enabled: false, address: '127.0.0.1', port: 1812, timeoutMs: 500 }
    try { expect((await app.inject({ method: 'PUT', url: '/', payload })).statusCode).toBe(200); expect(service.update).toHaveBeenCalledWith(7, 11, payload) } finally { await app.close() }
  })
  it('does not probe when rate limit rejects', async () => {
    const { app, service, limiter } = await appFor(); limiter.check.mockRejectedValueOnce(Object.assign(new Error('Limit'), { statusCode: 429 }))
    try { expect((await app.inject({ method: 'POST', url: '/test-authentication', payload: { username: 'test', password: 'ephemeral' } })).statusCode).toBe(429); expect(service.test).not.toHaveBeenCalled() } finally { await app.close() }
  })
})
