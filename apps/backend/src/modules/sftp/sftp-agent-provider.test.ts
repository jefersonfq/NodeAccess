import { beforeEach, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { PassThrough } from 'node:stream'
import type { HostCredentials } from '../ssh/ssh.repository.js'
import { SftpAgentProvider, SftpGatewayAgentOwner, sftpHostFingerprint } from './sftp-agent-provider.js'
import { sftpPrincipal } from './sftp-principal.js'
const session = vi.hoisted(() => vi.fn())
vi.mock('../auth/current-session.js', () => ({ assertCurrentUserSession: session }))
vi.mock('../trials/trial-policy.js', () => ({ assertTrialHostAccess: vi.fn(() => Promise.resolve(null)), assertTrialResource: vi.fn(), assertTrialUserAccess: vi.fn() }))
const principal = { sub: '2', tenantId: 3, role: 'user' as const, isPlatformAdmin: false, canManageHosts: false, canViewLiveSessions: false, sessionVersion: 1, sid: randomUUID() }
function fixture() {
  const host = { id: 7, tenantId: 3, ip: '192.0.2.7', port: 22, deviceProfile: 'server_ssh', connectionMode: 'AGENT_USER', bastion: null } as HostCredentials
  const agent = { agentId: 9, tenantId: 3, connectionId: randomUUID(), isDefault: false, connectedAt: new Date() }
  const route = { agent, source: 'user' }
  const socket = new PassThrough()
  const repo = { findHostWithCredentials: vi.fn(() => Promise.resolve(host)), hasEffectiveHostPermission: vi.fn(() => Promise.resolve(true)) }
  const registry = { resolveForConnectionMode: vi.fn(() => route), resolvePrivateAccessConnector: vi.fn(() => route), getActiveById: vi.fn(() => agent), createAuthorizedConnection: vi.fn(() => Promise.resolve(socket)) }
  const owner = new SftpGatewayAgentOwner(repo as never, registry as never)
  const context = { principal, hostId: host.id, hostFingerprint: sftpHostFingerprint(host) }
  return { host, agent, socket, repo, registry, owner, context }
}
beforeEach(() => { vi.clearAllMocks(); session.mockResolvedValue(undefined) })

describe('gateway SFTP route authorization', () => {
  it('binds tenant, user, host, generation and current login before opening', async () => {
    const s = fixture(), offer = (await s.owner.offer(s.context))!, signal = new AbortController().signal
    await expect(s.owner.open(s.context, offer, signal)).resolves.toBe(s.socket)
    expect(session).toHaveBeenCalledWith(expect.objectContaining({ sid: principal.sid, sessionVersion: 1 }))
    expect(s.registry.createAuthorizedConnection).toHaveBeenCalledWith(s.agent, expect.any(String), '192.0.2.7', 22,
      { userId: 2, tenantId: 3, hostId: 7, purpose: 'connect' }, signal)
    s.socket.destroy()
  })
  it.each(['session', 'tenant', 'acl', 'host', 'generation', 'default'])('rejects changed %s between offer and open', async change => {
    const s = fixture(), offer = (await s.owner.offer(s.context))!
    if (change === 'session') session.mockRejectedValue(new Error('revoked'))
    if (change === 'tenant') s.host.tenantId = 4
    if (change === 'acl') s.repo.hasEffectiveHostPermission.mockResolvedValue(false)
    if (change === 'host') s.host.ip = '192.0.2.8'
    if (change === 'generation') s.agent.connectionId = randomUUID()
    if (change === 'default') s.agent.isDefault = true
    await expect(s.owner.open(s.context, offer, new AbortController().signal)).rejects.toThrow()
    expect(s.registry.createAuthorizedConnection).not.toHaveBeenCalled()
  })
  it('does not open TCP after cancellation while authorization was stalled', async () => {
    const s = fixture(), offer = (await s.owner.offer(s.context))!, abort = new AbortController()
    let release!: () => void
    session.mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve }))
    const pending = s.owner.open(s.context, offer, abort.signal)
    abort.abort(); release()
    await expect(pending).rejects.toThrow()
    expect(s.registry.createAuthorizedConnection).not.toHaveBeenCalled()
  })
  it('destroys the new socket if login is revoked during TCP opening', async () => {
    const s = fixture(), offer = (await s.owner.offer(s.context))!
    s.registry.createAuthorizedConnection.mockImplementation(() => { session.mockRejectedValue(new Error('revoked')); return Promise.resolve(s.socket) })
    await expect(s.owner.open(s.context, offer, new AbortController().signal)).rejects.toThrow('revoked')
    expect(s.socket.destroyed).toBe(true)
  })
  it('uses only the configured private connector selection', async () => {
    const s = fixture(); s.host.connectionMode = 'PRIVATE_ACCESS_CONNECTOR'; s.host.privateAccessConnectorId = 9
    await s.owner.offer({ ...s.context, hostFingerprint: sftpHostFingerprint(s.host) })
    expect(s.registry.resolvePrivateAccessConnector).toHaveBeenCalledWith(3, '192.0.2.7', 22, 9)
    expect(s.registry.resolveForConnectionMode).not.toHaveBeenCalled()
  })
  it('AUTO discovery failure cannot become a direct or bastion connection', async () => {
    const s = fixture(); s.host.connectionMode = 'AUTO'
    const bus = { select: vi.fn(() => Promise.reject(new Error('discovery timeout'))) }
    await expect(sftpPrincipal.run(principal, () => new SftpAgentProvider(bus as never).select(s.host, 2, 3))).rejects.toMatchObject({ code: 'SFTP_AGENT_UNAVAILABLE' })
    expect(bus.select).toHaveBeenCalledOnce()
    await expect(new SftpAgentProvider(bus as never).select(s.host, 2, 3)).rejects.toMatchObject({ code: 'SFTP_AGENT_UNAVAILABLE' })
    expect(bus.select).toHaveBeenCalledOnce()
  })
})
