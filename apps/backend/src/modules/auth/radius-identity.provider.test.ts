import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@prisma/client'
import type { UserRepository } from '../users/user.repository.js'
import { RadiusConfiguration } from './radius-config.js'
import { RadiusIdentityProvider } from './radius-identity.provider.js'
import { RadiusUnavailableError } from './radius-client.js'
import type { RadiusAuthenticator } from './radius-client.js'

const trial = vi.hoisted(() => ({ assertNotTrial: vi.fn() }))
vi.mock('../trials/trial-policy.js', () => trial)
beforeEach(() => { trial.assertNotTrial.mockReset().mockResolvedValue(undefined) })

const config = RadiusConfiguration.fromEntries([
  { tenantId: 7, address: '127.0.0.1', port: 1812, secret: 'synthetic-radius-secret-32-bytes!!' },
])
const input = { tenantId: 7, email: 'radius@example.test', password: ' synthetic password ' }
function user(overrides: Partial<User> = {}): User {
  return { id: 42, tenantId: 7, email: input.email, active: true, deletedAt: null, lockedUntil: null, sessionVersion: 0, ...overrides } as User
}
function harness(result: 'accept' | 'reject' | 'challenge' = 'accept', initial: User | null = user()) {
  const users = { findByEmail: vi.fn().mockResolvedValue(initial) }
  const client = { authenticate: vi.fn<RadiusAuthenticator['authenticate']>().mockResolvedValue(result) }
  const provider = new RadiusIdentityProvider(config, users as unknown as UserRepository, client)
  return { provider, users, client }
}

describe('RADIUS identity provider', () => {
  it('has its own identity and passes exact credentials only to the tenant endpoint', async () => {
    const { provider, users, client } = harness()
    expect(provider.type).toBe('radius')
    expect(provider.providerKey).toBe('radius')
    await expect(provider.authenticate(input)).resolves.toEqual({ user: user(), passwordValid: true })
    expect(client.authenticate).toHaveBeenCalledWith(config.get(7), input.email, input.password)
    expect(users.findByEmail).toHaveBeenNthCalledWith(1, input.email, 7)
    expect(users.findByEmail).toHaveBeenNthCalledWith(2, input.email, 7)
    expect(trial.assertNotTrial).toHaveBeenCalledTimes(2)
  })

  it('does not query users or network for a tenant without explicit configuration', async () => {
    const { provider, users, client } = harness()
    await expect(provider.authenticate({ ...input, tenantId: 8 })).resolves.toEqual({ user: null, passwordValid: false })
    expect(users.findByEmail).not.toHaveBeenCalled()
    expect(client.authenticate).not.toHaveBeenCalled()
  })

  it.each([null, user({ active: false }), user({ deletedAt: new Date() }), user({ tenantId: 8 }),
    user({ email: 'different@example.test' }), user({ lockedUntil: new Date(Date.now() + 60_000) })])(
    'rejects an ineligible account before the network', async account => {
      const { provider, client } = harness('accept', account)
      await expect(provider.authenticate(input)).resolves.toEqual({ user: account, passwordValid: false })
      expect(client.authenticate).not.toHaveBeenCalled()
    },
  )

  it('preserves explicit Access-Reject as invalid credentials', async () => {
    const { provider } = harness('reject')
    await expect(provider.authenticate(input)).resolves.toEqual({ user: user(), passwordValid: false })
  })

  it('distinguishes unsupported Challenge from wrong password', async () => {
    const { provider } = harness('challenge')
    await expect(provider.authenticate(input)).rejects.toBeInstanceOf(RadiusUnavailableError)
  })

  it('masks transport/database failures and does not convert them to wrong passwords', async () => {
    const { provider, client, users } = harness()
    client.authenticate.mockRejectedValueOnce(new Error('synthetic-secret-and-endpoint'))
    await expect(provider.authenticate(input)).rejects.toEqual(new RadiusUnavailableError())
    users.findByEmail.mockRejectedValueOnce(new Error('database details'))
    await expect(provider.authenticate(input)).rejects.toEqual(new RadiusUnavailableError())
  })

  it('rejects trials before any network request', async () => {
    const { provider, users, client } = harness()
    trial.assertNotTrial.mockRejectedValueOnce(new Error('trial'))
    await expect(provider.authenticate(input)).rejects.toBeInstanceOf(RadiusUnavailableError)
    expect(users.findByEmail).not.toHaveBeenCalled()
    expect(client.authenticate).not.toHaveBeenCalled()
  })

  it.each([null, user({ id: 43 }), user({ tenantId: 8 }), user({ active: false }), user({ deletedAt: new Date() }),
    user({ lockedUntil: new Date(Date.now() + 60_000) }), user({ email: 'changed@example.test' }), user({ sessionVersion: 1 })])(
    'rereads the account and refuses changes during the request', async current => {
      const { provider, users, client } = harness()
      users.findByEmail.mockResolvedValueOnce(user()).mockResolvedValueOnce(current)
      await expect(provider.authenticate(input)).rejects.toBeInstanceOf(RadiusUnavailableError)
      expect(client.authenticate).toHaveBeenCalledTimes(1)
    },
  )

  it('rechecks trial exclusion after the remote response', async () => {
    const { provider } = harness()
    trial.assertNotTrial.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('became a trial'))
    await expect(provider.authenticate(input)).rejects.toBeInstanceOf(RadiusUnavailableError)
  })
})
