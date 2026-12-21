import Fastify from 'fastify'
import jwt from 'jsonwebtoken'
import * as speakeasy from 'speakeasy'
import { describe, expect, it, vi } from 'vitest'
import type { User } from '@prisma/client'

vi.hoisted(() => {
  process.env.DATABASE_URL ||= 'mysql://user:pass@127.0.0.1:3306/nodeaccess_test'
  process.env.REDIS_URL ||= 'redis://127.0.0.1:6379'
  process.env.JWT_SECRET ||= 'test-jwt-secret-with-at-least-32-chars'
  process.env.PEM_ENCRYPTION_KEY ||= '00'.repeat(32)
  process.env.NODE_ENV ||= 'test'
})

import { env } from '../../config/env.js'
import { AccountLockedError, UnauthorizedError } from '../../shared/errors.js'
import type { AuthMethod, RefreshTokenPayload, TempTokenPayload } from '../../shared/guards.js'
import { AuthService } from './auth.service.js'
import type { PasswordLoginPolicyProvider } from './auth.service.js'
import { AuthController } from './auth.controller.js'
import { authRoutes } from './auth.routes.js'
import { TotpService } from './totp.service.js'
import type { IdentityProviderAuthenticateInput, IdentityProviderAuthenticateResult } from './identity-provider.js'

// The HTTP/controller/service/TOTP boundary is real. Persistence, rate limiting,
// tenant policy and the RADIUS provider are synthetic; this is not the UDP lab.
type Mode = Awaited<ReturnType<PasswordLoginPolicyProvider['getPasswordLoginMode']>>
const tenantId = 7
const syntheticTotpSecret = 'JBSWY3DPEHPK3PXP'

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 42, tenantId, name: 'RADIUS Lab User', email: 'radius@example.test',
    passwordHash: null, role: 'USER', active: true, deletedAt: null,
    mfaEnabled: true, mfaSecret: syntheticTotpSecret, failedLoginAttempts: 0,
    lockedUntil: null, canManageHosts: false, forcePasswordChange: false,
    sessionVersion: 0, preferencesJson: null,
    createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  } as User
}

function harness({ user = makeUser(), mode = 'radius_only' }: { user?: User; mode?: Mode } = {}) {
  const tenant = { id: tenantId, name: 'RADIUS Lab', slug: 'radius-lab', active: true }
  const userRepo = {
    findTenantBySlug: vi.fn<() => Promise<typeof tenant | null>>().mockResolvedValue(tenant),
    findTenantById: vi.fn().mockResolvedValue(tenant),
    findByIdInTenant: vi.fn().mockResolvedValue(user),
    resetFailedAttempts: vi.fn().mockResolvedValue(undefined),
    incrementFailedAttempts: vi.fn().mockResolvedValue(1),
    lockAccount: vi.fn().mockResolvedValue(undefined),
    logAuthEvent: vi.fn().mockResolvedValue(undefined),
    isPlatformAdmin: vi.fn().mockResolvedValue(false),
    canViewLiveSessions: vi.fn().mockResolvedValue(false),
    findAvatarMetadata: vi.fn().mockResolvedValue(null),
    findSessionVersion: vi.fn().mockResolvedValue(0),
    saveMfaSecret: vi.fn().mockResolvedValue(undefined),
  }
  const refreshStore = new Map<string, string>()
  const redis = {
    set: vi.fn((key: string, value: string) => { refreshStore.set(key, value); return Promise.resolve('OK') }),
    get: vi.fn((key: string) => Promise.resolve(refreshStore.get(key) ?? null)),
    del: vi.fn((key: string) => Promise.resolve(Number(refreshStore.delete(key)))),
  }
  const provider = (type: 'local' | 'ldap' | 'radius') => ({
    type, providerKey: type,
    authenticate: vi.fn<(input: IdentityProviderAuthenticateInput) => Promise<IdentityProviderAuthenticateResult>>()
      .mockResolvedValue({ user, passwordValid: true }),
  })
  const radius = provider('radius'), local = provider('local'), ldap = provider('ldap')
  let currentMode = mode
  const policy = {
    getPasswordLoginMode: vi.fn(() => Promise.resolve(currentMode)),
    getPasswordLockoutPolicy: vi.fn().mockResolvedValue({ maxAttempts: 5, durationMinutes: 15 }),
    canRefreshSession: vi.fn((_tenant: number, _email: string, method?: AuthMethod) => Promise.resolve(
      method === 'radius' ? currentMode === 'radius_only'
        : method === 'break_glass' ? currentMode === 'break_glass'
          : currentMode === 'standard',
    )),
  }
  const sessions = {
    record: vi.fn().mockResolvedValue(undefined), touch: vi.fn().mockResolvedValue(undefined),
  }
  const totp = new TotpService()
  const verify = vi.spyOn(totp, 'verify')
  const service = new AuthService(userRepo as never, totp, redis as never,
    undefined, undefined, undefined, local, ldap, policy, undefined, sessions as never, radius)
  return { service, userRepo, redis, refreshStore, radius, local, ldap, policy, sessions, verify,
    setMode: (value: Mode) => { currentMode = value }, user }
}

function totpCode(): string { return speakeasy.totp({ secret: syntheticTotpSecret, encoding: 'base32' }) }
function temporary(authMethod: AuthMethod, stage: TempTokenPayload['stage'] = 'mfa_pending'): string {
  return jwt.sign({ sub: '42', tenantId, authMethod, stage }, env.JWT_SECRET, { expiresIn: '5m' })
}

describe('RADIUS authentication orchestration with synthetic provider and persistence', () => {
  it('Accept yields only a radius MFA challenge; valid real TOTP preserves radius in refresh and session records', async () => {
    const h = harness()
    const pending = await h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})
    expect(jwt.verify(pending.tempToken, env.JWT_SECRET)).toMatchObject({ tenantId, authMethod: 'radius', stage: 'mfa_pending' })
    expect(pending).not.toHaveProperty('accessToken')
    expect(pending).not.toHaveProperty('refreshToken')
    expect(h.redis.set).not.toHaveBeenCalled()
    expect(h.local.authenticate).not.toHaveBeenCalled()
    expect(h.ldap.authenticate).not.toHaveBeenCalled()
    expect(h.radius.authenticate).toHaveBeenCalledWith({ tenantId, email: h.user.email, password: 'synthetic-password' })

    const tokens = await h.service.verifyTotp(totpCode(), pending.tempToken, {})
    const refresh = jwt.verify(tokens.refreshToken, env.JWT_SECRET) as RefreshTokenPayload
    expect(refresh).toMatchObject({ sub: '42', authMethod: 'radius', stage: 'refresh' })
    expect(jwt.verify(tokens.accessToken, env.JWT_SECRET)).toMatchObject({ tenantId, stage: 'authenticated', sid: refresh.jti })
    expect(h.sessions.record).toHaveBeenCalledWith(refresh.jti, { userId: 42, tenantId, authMethod: 'radius', deviceId: null }, {}, expect.any(Number))
    const renewed = await h.service.refresh(tokens.refreshToken)
    expect(jwt.verify(renewed.accessToken, env.JWT_SECRET)).toMatchObject({ tenantId, sid: refresh.jti, stage: 'authenticated' })
    expect(h.policy.canRefreshSession).toHaveBeenCalledWith(tenantId, h.user.email, 'radius')
    expect(h.sessions.touch).toHaveBeenCalledWith(refresh.jti, { userId: 42, tenantId, authMethod: 'radius' }, {})
  })

  it('invalid TOTP after Accept never creates a refresh session', async () => {
    const h = harness()
    const pending = await h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})
    await expect(h.service.verifyTotp('not-a-totp', pending.tempToken, {})).rejects.toThrow('Código TOTP inválido')
    expect(h.verify).toHaveBeenCalled()
    expect(h.redis.set).not.toHaveBeenCalled()
    expect(h.sessions.record).not.toHaveBeenCalled()
  })

  it('Accept without configured MFA stays in setup and does not create an authenticated session', async () => {
    const h = harness({ user: makeUser({ mfaEnabled: false, mfaSecret: null }) })
    const pending = await h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})
    expect(pending.requiresMfaSetup).toBe(true)
    expect(jwt.verify(pending.tempToken, env.JWT_SECRET)).toMatchObject({ authMethod: 'radius', stage: 'mfa_setup' })
    expect(h.redis.set).not.toHaveBeenCalled()
  })

  it('Reject increments failed attempts without trying local or LDAP credentials', async () => {
    const h = harness()
    h.radius.authenticate.mockResolvedValue({ user: h.user, passwordValid: false })
    await expect(h.service.login(h.user.email, 'wrong-password', 'radius-lab', {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.userRepo.incrementFailedAttempts).toHaveBeenCalledWith(42)
    expect(h.local.authenticate).not.toHaveBeenCalled()
    expect(h.ldap.authenticate).not.toHaveBeenCalled()
    expect(h.redis.set).not.toHaveBeenCalled()
  })

  it.each(['transport timeout', 'unsupported Access-Challenge', 'invalid response authenticator'])('%s does not consume the password attempt budget or fall back', async reason => {
    const h = harness()
    h.radius.authenticate.mockRejectedValue(new Error(reason))
    await expect(h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})).rejects.toThrow('Não foi possível entrar')
    expect(h.userRepo.incrementFailedAttempts).not.toHaveBeenCalled()
    expect(h.local.authenticate).not.toHaveBeenCalled()
    expect(h.ldap.authenticate).not.toHaveBeenCalled()
    expect(h.redis.set).not.toHaveBeenCalled()
    expect(JSON.stringify(h.userRepo.logAuthEvent.mock.calls)).not.toContain(reason)
    expect(JSON.stringify(h.userRepo.logAuthEvent.mock.calls)).not.toContain('synthetic-password')
  })

  it.each(['unknown', 'inactive'])('rejects %s tenant before invoking any provider', async kind => {
    const h = harness()
    h.userRepo.findTenantBySlug.mockResolvedValue(kind === 'unknown' ? null : { id: tenantId, name: 'Lab', slug: 'radius-lab', active: false })
    await expect(h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.radius.authenticate).not.toHaveBeenCalled()
    expect(h.local.authenticate).not.toHaveBeenCalled()
    expect(h.ldap.authenticate).not.toHaveBeenCalled()
  })

  it('blocked policy never consults RADIUS', async () => {
    const h = harness({ mode: 'blocked' })
    await expect(h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.radius.authenticate).not.toHaveBeenCalled()
  })

  it.each([
    { label: 'absent', user: null },
    { label: 'inactive', user: makeUser({ active: false }) },
    { label: 'deleted', user: makeUser({ deletedAt: new Date() }) },
    { label: 'another tenant', user: makeUser({ tenantId: 8 }) },
  ])('rejects an accepted identity that is $label', async ({ user }) => {
    const h = harness()
    h.radius.authenticate.mockResolvedValue({ user, passwordValid: true })
    await expect(h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.userRepo.resetFailedAttempts).not.toHaveBeenCalled()
    expect(h.redis.set).not.toHaveBeenCalled()
  })

  it('rejects an accepted locked identity without resetting its lockout', async () => {
    const h = harness({ user: makeUser({ lockedUntil: new Date(Date.now() + 60_000) }) })
    await expect(h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})).rejects.toBeInstanceOf(AccountLockedError)
    expect(h.userRepo.resetFailedAttempts).not.toHaveBeenCalled()
    expect(h.redis.set).not.toHaveBeenCalled()
  })

  it('rejects Accept when tenant selection changed while RADIUS was pending', async () => {
    const h = harness()
    h.radius.authenticate.mockImplementation(() => {
      h.setMode('standard')
      return Promise.resolve({ user: h.user, passwordValid: true })
    })
    await expect(h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.userRepo.resetFailedAttempts).not.toHaveBeenCalled()
    expect(h.userRepo.incrementFailedAttempts).not.toHaveBeenCalled()
  })

  it.each(['local', 'ldap'] as const)('rejects old %s MFA tokens after RADIUS-only selection', async method => {
    const h = harness()
    await expect(h.service.verifyTotp(totpCode(), temporary(method), {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.verify).not.toHaveBeenCalled()
    expect(h.redis.set).not.toHaveBeenCalled()
  })

  it('rejects an old local setup token before replacing the MFA secret', async () => {
    const h = harness({ user: makeUser({ mfaEnabled: false, mfaSecret: null }) })
    await expect(h.service.setupTotp(temporary('local', 'mfa_setup'))).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.userRepo.saveMfaSecret).not.toHaveBeenCalled()
  })

  it('rejects radius MFA and refresh after disabling its tenant policy', async () => {
    const h = harness()
    const pending = await h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})
    const tokens = await h.service.verifyTotp(totpCode(), pending.tempToken, {})
    h.setMode('standard')
    h.verify.mockClear()
    await expect(h.service.verifyTotp(totpCode(), pending.tempToken, {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.verify).not.toHaveBeenCalled()
    await expect(h.service.refresh(tokens.refreshToken)).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.refreshStore.size).toBe(0)
  })

  it('rejects a radius MFA token revoked after Accept before validating TOTP', async () => {
    const h = harness()
    const pending = await h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})
    expect(jwt.verify(pending.tempToken, env.JWT_SECRET)).toMatchObject({ sessionVersion: 0 })
    h.userRepo.findByIdInTenant.mockResolvedValue(makeUser({ sessionVersion: 1 }))
    await expect(h.service.verifyTotp(totpCode(), pending.tempToken, {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.verify).not.toHaveBeenCalled()
    expect(h.redis.set).not.toHaveBeenCalled()
  })

  it('rechecks radius session revocation between resolving MFA and issuing tokens', async () => {
    const h = harness()
    const pending = await h.service.login(h.user.email, 'synthetic-password', 'radius-lab', {})
    h.userRepo.findSessionVersion.mockResolvedValue(1)
    await expect(h.service.verifyTotp(totpCode(), pending.tempToken, {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.verify).toHaveBeenCalled()
    expect(h.redis.set).not.toHaveBeenCalled()
    expect(h.sessions.record).not.toHaveBeenCalled()
  })

  it('keeps break-glass on local credentials and never falls back to RADIUS or LDAP', async () => {
    const h = harness({ mode: 'break_glass', user: makeUser({ role: 'ADMIN', passwordHash: 'synthetic-hash' }) })
    const pending = await h.service.login(h.user.email, 'local-password', 'radius-lab', {})
    expect(jwt.verify(pending.tempToken, env.JWT_SECRET)).toMatchObject({ authMethod: 'break_glass', stage: 'mfa_pending' })
    h.local.authenticate.mockResolvedValue({ user: h.user, passwordValid: false })
    await expect(h.service.login(h.user.email, 'wrong-password', 'radius-lab', {})).rejects.toBeInstanceOf(UnauthorizedError)
    expect(h.radius.authenticate).not.toHaveBeenCalled()
    expect(h.ldap.authenticate).not.toHaveBeenCalled()
  })

  it('runs the actual HTTP login, TOTP and refresh routes with an explicit synthetic provider boundary', async () => {
    const h = harness()
    const rateLimit = { check: vi.fn().mockResolvedValue(undefined) }
    const app = Fastify({ logger: false })
    await app.register(instance => authRoutes(instance, new AuthController(h.service, rateLimit as never)), { prefix: '/auth' })
    try {
      const first = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: h.user.email, password: 'synthetic-password', tenantSlug: 'radius-lab' } })
      expect(first.statusCode).toBe(200)
      const pending = first.json<{ tempToken: string }>()
      expect(first.json()).not.toHaveProperty('accessToken')
      expect(jwt.verify(pending.tempToken, env.JWT_SECRET)).toMatchObject({ authMethod: 'radius', stage: 'mfa_pending', tenantId })
      expect(rateLimit.check).toHaveBeenCalledWith(expect.objectContaining({ action: 'login', tenant: 'radius-lab' }))
      const second = await app.inject({ method: 'POST', url: '/auth/verify-totp', payload: { token: totpCode(), setupToken: pending.tempToken } })
      expect(second.statusCode).toBe(200)
      const tokens = second.json<{ accessToken: string; refreshToken: string }>()
      expect(jwt.verify(tokens.refreshToken, env.JWT_SECRET)).toMatchObject({ authMethod: 'radius', stage: 'refresh' })
      const renewed = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: tokens.refreshToken } })
      expect(renewed.statusCode).toBe(200)
      expect(jwt.verify(renewed.json<{ accessToken: string }>().accessToken, env.JWT_SECRET)).toMatchObject({ tenantId, stage: 'authenticated' })
      h.radius.authenticate.mockRejectedValue(new Error('secret diagnostic not for HTTP'))
      const denied = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: h.user.email, password: 'synthetic-password', tenantSlug: 'radius-lab' } })
      expect(denied.statusCode).toBe(401)
      expect(denied.body).not.toContain('secret diagnostic')
      expect(h.local.authenticate).not.toHaveBeenCalled()
      expect(h.ldap.authenticate).not.toHaveBeenCalled()
    } finally { await app.close() }
  })
})
