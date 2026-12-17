import { createHash, randomUUID } from 'node:crypto'
import type { Duplex } from 'node:stream'
import type { HostCredentials, SshRepository } from '../ssh/ssh.repository.js'
import type { AgentRegistry, ResolvedAgentRoute } from '../agents/agent.registry.js'
import { assertCurrentUserSession } from '../auth/current-session.js'
import { assertTrialHostAccess, assertTrialResource, assertTrialUserAccess } from '../trials/trial-policy.js'
import { deviceCapabilities } from '@nodeaccess/shared'
import { AppError, ForbiddenError } from '../../shared/errors.js'
import type { JwtPayload } from '../../shared/guards.js'
import type { SftpAgentBus, SftpAgentOwner } from './sftp-agent-bus.js'
import type { SftpAgentContext, SftpAgentOffer } from './sftp-agent-wire.js'
import { sftpPrincipal } from './sftp-principal.js'

export function sftpHostFingerprint(host: HostCredentials): string {
  return createHash('sha256').update(JSON.stringify({
    id: host.id, tenantId: host.tenantId, ip: host.ip, port: host.port, mode: host.connectionMode,
    connector: host.privateAccessConnectorId, profile: host.deviceProfile, sshUser: host.sshUser,
    authType: host.authType, password: host.passwordEncrypted, pem: host.pemKey,
    onePassword: host.onePasswordRef, pin: host.trustedHostKeyFingerprint, bastion: host.bastion,
  })).digest('hex')
}

export interface SftpTransportRoute {
  type: 'direct' | 'bastion' | 'user_agent' | 'tenant_agent' | 'private_access_connector'
  agentId?: number
  generation?: string
  owner?: string
  openSocket?: () => Promise<Duplex>
}

export class SftpAgentProvider {
  constructor(private readonly bus?: SftpAgentBus) {}
  async select(host: HostCredentials, userId: number, tenantId: number): Promise<SftpTransportRoute> {
    if (!host.connectionMode || host.connectionMode === 'DIRECT') return { type: host.bastion ? 'bastion' : 'direct' }
    const principal = sftpPrincipal.getStore()
    if (!this.bus || !principal || Number(principal.sub) !== userId || principal.tenantId !== tenantId) {
      throw new AppError('Transporte SFTP pelo agente indisponível neste contexto', 503, 'SFTP_AGENT_UNAVAILABLE')
    }
    try {
      const selection = await this.bus.select({ principal, hostId: host.id, hostFingerprint: sftpHostFingerprint(host) })
      return {
        type: selection.offer.source === 'private_access' ? 'private_access_connector' : selection.offer.source === 'user' ? 'user_agent' : 'tenant_agent',
        agentId: selection.offer.agentId, generation: selection.offer.generation, owner: selection.owner,
        openSocket: async (): Promise<Duplex> => {
          try { return await this.bus!.open(selection) }
          catch { throw new AppError('A rota SFTP pelo agente foi interrompida', 503, 'SFTP_AGENT_UNAVAILABLE') }
        },
      }
    } catch {
      // Absence of an offer does not prove global absence. In particular AUTO never falls back here.
      throw new AppError('Não foi possível confirmar a rota SFTP pelo agente. Verifique a conexão do agente e tente novamente.', 503, 'SFTP_AGENT_UNAVAILABLE')
    }
  }
}

export class SftpGatewayAgentOwner implements SftpAgentOwner {
  constructor(private readonly repo: SshRepository, private readonly registry: AgentRegistry) {}

  private async authorizedHost(context: SftpAgentContext): Promise<HostCredentials> {
    const principal = context.principal
    await assertCurrentUserSession({ ...principal, email: '', forcePasswordChange: false, stage: 'authenticated' } as JwtPayload)
    const host = await this.repo.findHostWithCredentials(context.hostId, principal.tenantId)
    if (!host || host.tenantId !== principal.tenantId || sftpHostFingerprint(host) !== context.hostFingerprint
      || !deviceCapabilities(host.deviceProfile).sftp || host.connectionMode === 'DIRECT') throw new ForbiddenError()
    if (!await this.repo.hasEffectiveHostPermission(host.id, principal.tenantId, Number(principal.sub), 'connect', principal.role === 'admin' ? 'ADMIN' : 'USER')) throw new ForbiddenError()
    const trial = await assertTrialHostAccess(principal.tenantId, host)
    if (trial) { await assertTrialResource(principal.tenantId, 'sftp'); await assertTrialUserAccess(principal.tenantId, Number(principal.sub), principal.sessionVersion) }
    return host
  }

  private resolve(context: SftpAgentContext, host: HostCredentials): ResolvedAgentRoute | null {
    return host.connectionMode === 'PRIVATE_ACCESS_CONNECTOR'
      ? this.registry.resolvePrivateAccessConnector(host.tenantId, host.ip, host.port, host.privateAccessConnectorId)
      : this.registry.resolveForConnectionMode(host.connectionMode, Number(context.principal.sub), host.tenantId)
  }

  async offer(context: SftpAgentContext): Promise<SftpAgentOffer | null> {
    const host = await this.authorizedHost(context)
    const route = this.resolve(context, host)
    if (!route?.agent.connectionId || route.agent.tenantId !== context.principal.tenantId) return null
    return { agentId: route.agent.agentId, generation: route.agent.connectionId,
      isDefault: route.agent.isDefault, priority: route.agent.priority ?? 100, connectedAt: route.agent.connectedAt.getTime(),
      source: host.connectionMode === 'PRIVATE_ACCESS_CONNECTOR' ? 'private_access' : route.source, expiresAt: Date.now() + 5000 }
  }

  async open(context: SftpAgentContext, offer: SftpAgentOffer, signal: AbortSignal): Promise<Duplex> {
    signal.throwIfAborted()
    const host = await this.authorizedHost(context)
    signal.throwIfAborted()
    const route = this.resolve(context, host)
    if (offer.expiresAt <= Date.now() || !route || route.agent.agentId !== offer.agentId || route.agent.connectionId !== offer.generation
      || route.agent.isDefault !== offer.isDefault || (route.agent.priority ?? 100) !== offer.priority
      || route.agent.connectedAt.getTime() !== offer.connectedAt) throw new ForbiddenError()
    const socket = await this.registry.createAuthorizedConnection(route.agent, randomUUID(), host.ip, host.port,
      { userId: Number(context.principal.sub), tenantId: context.principal.tenantId, hostId: host.id, purpose: 'connect' }, signal)
    try {
      await this.authorizedHost(context)
      signal.throwIfAborted()
      if (socket.destroyed || this.registry.getActiveById(offer.agentId)?.connectionId !== offer.generation) throw new ForbiddenError()
      return socket
    } catch (error) { socket.destroy(); throw error }
  }

  async revalidate(context: SftpAgentContext): Promise<void> { await this.authorizedHost(context) }
}
