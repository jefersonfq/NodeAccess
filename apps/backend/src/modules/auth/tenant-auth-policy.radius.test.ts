import { describe, expect, it, vi } from 'vitest'
vi.hoisted(() => {
  process.env.DATABASE_URL ||= 'mysql://test:test@127.0.0.1:3306/test'
  process.env.REDIS_URL ||= 'redis://127.0.0.1:6379'
  process.env.JWT_SECRET ||= 'radius-policy-synthetic-jwt-secret-32-chars'
  process.env.PEM_ENCRYPTION_KEY ||= '00'.repeat(32)
  process.env.NODE_ENV ||= 'test'
})
import { TenantAuthPolicyService } from './tenant-auth-policy.service.js'
import { DEFAULT_TENANT_AUTH_POLICY } from './auth-policy.js'
import { vaultAuthMethod } from '../vault-security/vault-identity.js'

function harness() {
  const repository = { find: vi.fn().mockResolvedValue(DEFAULT_TENANT_AUTH_POLICY),
    getBreakGlass: vi.fn().mockResolvedValue({ email: 'recovery@example.test', userId: 1, validatedAt: new Date() }) }
  const radius = { has: vi.fn((tenantId: number) => tenantId === 7) }
  return { repository, radius, policy: new TenantAuthPolicyService(repository as never, {} as never, {} as never, radius) }
}
describe('server-managed RADIUS policy', () => {
  it('selects RADIUS exclusively for configured tenants and preserves local recovery', async () => {
    const { policy } = harness()
    await expect(policy.getPasswordLoginMode(7, 'user@example.test')).resolves.toBe('radius_only')
    await expect(policy.getPasswordLoginMode(7, ' RECOVERY@EXAMPLE.TEST ')).resolves.toBe('break_glass')
    await expect(policy.getPasswordLoginMode(8, 'user@example.test')).resolves.toBe('standard')
  })
  it('blocks RADIUS without validated recovery and preserves mandatory SSO', async () => {
    const { policy, repository } = harness()
    repository.getBreakGlass.mockResolvedValueOnce(null)
    await expect(policy.getPasswordLoginMode(7, 'user@example.test')).resolves.toBe('blocked')
    repository.find.mockResolvedValue({ ...DEFAULT_TENANT_AUTH_POLICY, ssoRequired: true, localLoginEnabled: false })
    await expect(policy.getPasswordLoginMode(7, 'user@example.test')).resolves.toBe('blocked')
    await expect(policy.getPasswordLoginMode(7, 'recovery@example.test')).resolves.toBe('break_glass')
  })
  it('rejects legacy password refresh under RADIUS and RADIUS refresh after removal', async () => {
    const { policy, radius } = harness()
    for (const method of ['local', 'ldap', undefined] as const) await expect(policy.canRefreshSession(7, 'user@example.test', method)).resolves.toBe(false)
    await expect(policy.canRefreshSession(7, 'user@example.test', 'radius')).resolves.toBe(true)
    await expect(policy.canRefreshSession(7, 'recovery@example.test', 'radius')).resolves.toBe(false)
    await expect(policy.canRefreshSession(7, 'recovery@example.test', 'break_glass')).resolves.toBe(true)
    radius.has.mockReturnValue(false)
    await expect(policy.canRefreshSession(7, 'user@example.test', 'radius')).resolves.toBe(false)
  })
  it('does not reinterpret a RADIUS session as local or LDAP Vault authority', () => {
    expect(vaultAuthMethod('radius', false)).toBeNull()
    expect(vaultAuthMethod('radius', true)).toBeNull()
  })
})
