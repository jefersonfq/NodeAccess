import { writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import Fastify from 'fastify'
import jwt from 'jsonwebtoken'
import speakeasy from 'speakeasy'
import { afterEach, expect, it, vi } from 'vitest'
import type { User } from '@prisma/client'

vi.hoisted(() => {
  process.env.DATABASE_URL ||= 'mysql://test:test@127.0.0.1:3306/test'
  process.env.REDIS_URL ||= 'redis://127.0.0.1:6379'
  process.env.JWT_SECRET ||= 'radius-live-synthetic-jwt-secret-32-characters'
  process.env.PEM_ENCRYPTION_KEY ||= '00'.repeat(32)
  process.env.NODE_ENV ||= 'test'
})
import { env } from '../../config/env.js'
import { AuthService } from './auth.service.js'
import { AuthController } from './auth.controller.js'
import { authRoutes } from './auth.routes.js'
import { RadiusConfiguration } from './radius-config.js'
import { RadiusIdentityProvider } from './radius-identity.provider.js'
import { RadiusUdpClient } from './radius-client.js'
import { TenantAuthPolicyService } from './tenant-auth-policy.service.js'
import { DEFAULT_TENANT_AUTH_POLICY } from './auth-policy.js'
import { TotpService } from './totp.service.js'

interface LabCredentials { address: string; port: number; secret: string; username: string; password: string }
interface LabReport { runId: string; passed: boolean; cleanupVerified: boolean; nodeAccessLoginIntegrated: boolean; checks: Array<{ passed: boolean }> }
interface LabModule { runRadiusLab(options: { enabled: boolean; exerciseApplication: (credentials: LabCredentials) => Promise<void> }): Promise<LabReport> }
afterEach(() => vi.unstubAllEnvs())

it.skipIf(process.env.NODEACCESS_RADIUS_LOGIN_LAB !== 'true')('FreeRADIUS real + NodeAccess HTTP login, TOTP and fail-closed policy (synthetic persistence)', async () => {
  const url = new URL('../../../../../tools/radius/lab.mjs', import.meta.url)
  const lab = await import(url.href) as LabModule
  let applicationFailure: unknown
  const checks: string[] = []
  const report = await lab.runRadiusLab({ enabled: true, exerciseApplication: async credentials => {
    vi.stubEnv('NODE_ENV', 'test'); vi.stubEnv('AUTH_RADIUS_UDP_LAB', 'true')
    vi.stubEnv('AUTH_RADIUS_UDP_LAB_ENDPOINTS', JSON.stringify([{ address: credentials.address, port: credentials.port }]))
    try {
      const totp = new TotpService(), setup = totp.generateSetup(credentials.username)
      const user = { id: 41, tenantId: 7, email: credentials.username, name: 'Synthetic RADIUS', role: 'USER',
        active: true, deletedAt: null, lockedUntil: null, mfaEnabled: true, mfaSecret: setup.secret,
        sessionVersion: 0, canManageHosts: false, forcePasswordChange: false } as User
      const users = {
        findTenantBySlug: vi.fn().mockImplementation((slug: string) => Promise.resolve(slug === 'radius-lab' ? { id: 7, active: true } : null)),
        findTenantById: vi.fn().mockResolvedValue({ id: 7, active: true }),
        findByEmail: vi.fn().mockImplementation((email: string, tenant: number) => Promise.resolve(email === user.email && tenant === 7 ? { ...user } : null)),
        findByIdInTenant: vi.fn().mockResolvedValue(user), resetFailedAttempts: vi.fn().mockResolvedValue(undefined),
        incrementFailedAttempts: vi.fn().mockResolvedValue(1), lockAccount: vi.fn().mockResolvedValue(undefined),
        logAuthEvent: vi.fn().mockResolvedValue(undefined), isPlatformAdmin: vi.fn().mockResolvedValue(false),
        canViewLiveSessions: vi.fn().mockResolvedValue(false), findAvatarMetadata: vi.fn().mockResolvedValue(null),
        findSessionVersion: vi.fn().mockResolvedValue(0),
      }
      const config = RadiusConfiguration.fromEntries([{ tenantId: 7, address: credentials.address, port: credentials.port, secret: credentials.secret, timeoutMs: 3000 }])
      const configured = { has: vi.fn((tenantId: number) => config.has(tenantId)) }
      const repository = { find: vi.fn().mockResolvedValue({ ...DEFAULT_TENANT_AUTH_POLICY, localLoginEnabled: false }),
        getBreakGlass: vi.fn().mockResolvedValue({ userId: 1, email: 'recovery@example.test', validatedAt: new Date() }) }
      const policy = new TenantAuthPolicyService(repository as never, {} as never, users as never, configured)
      const client = new RadiusUdpClient(), provider = new RadiusIdentityProvider(config, users as never, client)
      const redis = { set: vi.fn().mockResolvedValue('OK'), get: vi.fn().mockResolvedValue('7'), del: vi.fn().mockResolvedValue(1) }
      const local = { type: 'local' as const, providerKey: 'local', authenticate: vi.fn() }
      const ldap = { type: 'ldap' as const, providerKey: 'ldap', authenticate: vi.fn() }
      const sessions = { record: vi.fn().mockResolvedValue(undefined), touch: vi.fn().mockResolvedValue(undefined) }
      const service = new AuthService(users as never, totp, redis as never, undefined, undefined, undefined,
        local, ldap, policy, undefined, sessions as never, provider)
      const app = Fastify({ logger: false })
      app.setErrorHandler((error, _request, reply) => {
        const status = (error as { statusCode?: number }).statusCode ?? 500
        void reply.status(status).send({ code: 'REQUEST_REJECTED' })
      })
      await app.register(instance => authRoutes(instance, new AuthController(service, { check: vi.fn().mockResolvedValue(undefined) } as never)), { prefix: '/api/v1/auth' })
      try {
        const login = (password: string, tenantSlug = 'radius-lab'): ReturnType<typeof app.inject> => app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: user.email, password, tenantSlug } })
        const accepted = await login(credentials.password)
        expect(accepted.statusCode).toBe(200)
        const body = accepted.json<{ tempToken: string; accessToken?: string; refreshToken?: string }>()
        expect(body.accessToken).toBeUndefined(); expect(body.refreshToken).toBeUndefined()
        expect(jwt.verify(body.tempToken, env.JWT_SECRET)).toMatchObject({ authMethod: 'radius', stage: 'mfa_pending', tenantId: 7 })
        expect(redis.set).not.toHaveBeenCalled()
        checks.push('real-radius-accept-produces-only-mfa-token')
        let invalidCode = 0
        while (totp.verify(setup.secret, String(invalidCode).padStart(6, '0'))) invalidCode++
        const wrongMfa = await app.inject({ method: 'POST', url: '/api/v1/auth/verify-totp', payload: { setupToken: body.tempToken, token: String(invalidCode).padStart(6, '0') } })
        expect(wrongMfa.statusCode).toBe(403)
        expect(redis.set).not.toHaveBeenCalled()
        const token = speakeasy.totp({ secret: setup.secret, encoding: 'base32' })
        const mfa = await app.inject({ method: 'POST', url: '/api/v1/auth/verify-totp', payload: { setupToken: body.tempToken, token } })
        expect(mfa.statusCode).toBe(200)
        const tokens = mfa.json<{ accessToken: string; refreshToken: string }>()
        expect(jwt.verify(tokens.refreshToken, env.JWT_SECRET)).toMatchObject({ authMethod: 'radius', stage: 'refresh' })
        expect(jwt.verify(tokens.accessToken, env.JWT_SECRET)).toMatchObject({ tenantId: 7, stage: 'authenticated' })
        expect(sessions.record).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ authMethod: 'radius' }), expect.any(Object), expect.any(Number))
        checks.push('real-totp-required-before-session-issuance')
        const rejected = await login('synthetic-wrong-password')
        expect(rejected.statusCode).toBe(401); expect(users.incrementFailedAttempts).toHaveBeenCalledTimes(1)
        checks.push('real-radius-reject-counted-without-fallback')
        const missingTenant = await login(credentials.password, 'missing')
        expect(missingTenant.statusCode).toBe(401)
        expect(local.authenticate).not.toHaveBeenCalled(); expect(ldap.authenticate).not.toHaveBeenCalled()
        checks.push('tenant-selection-and-no-password-fallback')
        const badKey = { ...config.get(7)!, secret: 'wrong-shared-secret-at-least-32-characters', timeoutMs: 500 }
        await expect(client.authenticate(badKey, user.email, credentials.password)).rejects.toThrow('RADIUS_UNAVAILABLE')
        checks.push('real-wrong-shared-secret-never-authenticates')
        configured.has.mockReturnValue(false)
        await expect(service.verifyTotp(token, body.tempToken, {})).rejects.toThrow()
        await expect(service.refresh(tokens.refreshToken, {})).rejects.toThrow()
        checks.push('disabled-radius-rejects-pending-mfa-and-refresh')
      } finally { await app.close() }
    } catch (error) { applicationFailure = error; throw new Error('APPLICATION_ASSERTION_FAILED') }
  } })
  const directory = new URL('../../../../../.tmp/radius-login/', import.meta.url)
  await mkdir(directory, { recursive: true })
  const sourceHashes: Record<string, string> = {}
  for (const file of ['radius-client.ts', 'radius-config.ts', 'radius-identity.provider.ts', 'auth.service.ts', 'tenant-auth-policy.service.ts', 'radius-login.live.test.ts']) {
    sourceHashes[file] = createHash('sha256').update(await readFile(new URL(file, import.meta.url))).digest('hex')
  }
  await writeFile(new URL(`${report.runId}.json`, directory), JSON.stringify({ ...report, applicationChecks: checks, sourceHashes }, null, 2), { mode: 0o600 })
  expect(report.cleanupVerified).toBe(true)
  if (applicationFailure) throw applicationFailure instanceof Error ? applicationFailure : new Error('APPLICATION_CHECK_FAILED')
  expect(report.passed).toBe(true)
  expect(report.nodeAccessLoginIntegrated).toBe(true)
  expect(checks).toHaveLength(6)
}, 180_000)
