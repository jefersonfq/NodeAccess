import type { User } from '@prisma/client'
import type { UserRepository } from '../users/user.repository.js'
import { assertNotTrial } from '../trials/trial-policy.js'
import type { IdentityProvider, IdentityProviderAuthenticateInput, IdentityProviderAuthenticateResult } from './identity-provider.js'
import type { RadiusConfigurationSource } from './radius-config.js'
import { RadiusUnavailableError } from './radius-client.js'
import type { RadiusAuthenticator } from './radius-client.js'

function eligible(user: User | null, input: IdentityProviderAuthenticateInput): user is User {
  return !!user && user.active && !user.deletedAt && user.tenantId === input.tenantId
    && user.email.toLowerCase() === input.email.toLowerCase()
    && (!user.lockedUntil || user.lockedUntil <= new Date())
}

export class RadiusIdentityProvider implements IdentityProvider {
  readonly type = 'radius'
  readonly providerKey = 'radius'

  constructor(
    private readonly configurations: RadiusConfigurationSource,
    private readonly users: UserRepository,
    private readonly client: RadiusAuthenticator,
  ) {}

  async authenticate(input: IdentityProviderAuthenticateInput): Promise<IdentityProviderAuthenticateResult> {
    try {
      if (!await this.configurations.has(input.tenantId)) return { user: null, passwordValid: false }
      await assertNotTrial(input.tenantId)
      const user = await this.users.findByEmail(input.email, input.tenantId)
      if (!eligible(user, input)) return { user, passwordValid: false }
      const config = await this.configurations.get(input.tenantId)
      if (!config) throw new RadiusUnavailableError()
      const result = await this.client.authenticate(config, input.email, input.password)
      await assertNotTrial(input.tenantId)
      const current = await this.users.findByEmail(input.email, input.tenantId)
      if (!eligible(current, input) || current.id !== user.id || current.sessionVersion !== user.sessionVersion) {
        throw new RadiusUnavailableError()
      }
      if (result !== 'accept' && result !== 'reject') throw new RadiusUnavailableError()
      return { user: current, passwordValid: result === 'accept' }
    } catch {
      // Reject is the only remote response that becomes a wrong-password attempt.
      throw new RadiusUnavailableError()
    }
  }
}
