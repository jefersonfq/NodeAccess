import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { SftpService } from './sftp.service.js'
import { sftpHostFingerprint } from './sftp-agent-provider.js'
import { sftpPrincipal } from './sftp-principal.js'
import { assertCurrentUserSession } from '../auth/current-session.js'
import { assertTrialHostAccess, assertTrialResource, assertTrialUserAccess } from '../trials/trial-policy.js'
import { ForbiddenError } from '../../shared/errors.js'

vi.mock('../../config/env.js', () => ({ env: { PEM_ENCRYPTION_KEY: '0'.repeat(64) } }))
vi.mock('../auth/current-session.js', () => ({ assertCurrentUserSession: vi.fn() }))
vi.mock('../trials/trial-policy.js', () => ({
  assertTrialHostAccess: vi.fn(), assertTrialResource: vi.fn(), assertTrialUserAccess: vi.fn(),
}))

const principal = { sub: '20', tenantId: 1, role: 'user' as const, isPlatformAdmin: false, canManageHosts: false, canViewLiveSessions: false }
function setup() {
  const host = { id: 10, tenantId: 1, ip: '192.0.2.1', port: 22, deviceProfile: 'server_ssh' }
  const repo = { findHostWithCredentials: vi.fn().mockResolvedValue(host), hasEffectiveHostPermission: vi.fn().mockResolvedValue(true) }
  const service = new SftpService(repo as never, {} as never)
  const connection = () => Object.assign(new EventEmitter(), { end: vi.fn(), destroy: vi.fn() })
  const conn = connection(), bastionConn = connection()
  const opened = { conn, bastionConn, sftp: {}, hostFingerprint: sftpHostFingerprint(host as never), route: { openSocket: vi.fn() } }
  const open = vi.fn().mockResolvedValue(opened)
  Object.assign(service, { openSftp: open })
  const run = (work: Parameters<SftpService['withTransferChannel']>[4]) =>
    sftpPrincipal.run(principal, () => service.withTransferChannel(10, 20, 1, 'user', work))
  return { run, service, repo, host, conn, bastionConn, open }
}

afterEach(() => { vi.useRealTimers(); vi.resetAllMocks() })

it('rejects absent and mismatched identities before opening any transport', async () => {
  const { service, open } = setup()
  const run = () => service.withTransferChannel(10, 20, 1, 'user', vi.fn())
  await expect(run()).rejects.toBeInstanceOf(ForbiddenError)
  await expect(sftpPrincipal.run({ ...principal, tenantId: 2 }, run)).rejects.toBeInstanceOf(ForbiddenError)
  await expect(sftpPrincipal.run({ ...principal, sub: '21' }, run)).rejects.toBeInstanceOf(ForbiddenError)
  expect(open).not.toHaveBeenCalled()
})

it('checks trial limits and effective permissions for the original tenant', async () => {
  const { service, repo } = setup()
  vi.mocked(assertTrialHostAccess).mockResolvedValueOnce({} as never)
  await service.authorizeTransferHost(10, 20, 1, 'admin')
  expect(assertTrialResource).toHaveBeenCalledWith(1, 'sftp')
  expect(assertTrialUserAccess).toHaveBeenCalledWith(1, 20)
  expect(repo.hasEffectiveHostPermission).toHaveBeenCalledWith(10, 1, 20, 'connect', 'ADMIN')
  repo.findHostWithCredentials.mockResolvedValueOnce(null)
  await expect(service.authorizeTransferHost(10, 20, 1, 'user')).rejects.toMatchObject({ statusCode: 404 })
})

it('omits the socket factory and rechecks the session, host and ACL before continuing', async () => {
  const { run, host, repo, conn, bastionConn } = setup()
  await run(async channel => {
    expect(channel.route).not.toHaveProperty('openSocket')
    repo.hasEffectiveHostPermission.mockResolvedValueOnce(false)
    await expect(channel.authorize()).rejects.toBeInstanceOf(ForbiddenError)
    host.port++
    await expect(channel.authorize()).rejects.toThrow('configuração do host mudou')
    expect(assertCurrentUserSession).toHaveBeenCalledTimes(3)
    conn.emit('close')
    expect(channel.signal.aborted).toBe(true)
    await expect(channel.authorize()).rejects.toThrow()
  })
  expect(conn.listenerCount('close')).toBe(0)
  expect(conn.destroy).toHaveBeenCalledOnce()
  expect(bastionConn.destroy).toHaveBeenCalledOnce()
})

it('denies a changed fingerprint before delivery and closes both transports on timeout', async () => {
  vi.useFakeTimers()
  const { run, host, conn, bastionConn } = setup()
  const work = vi.fn()
  host.port++
  await expect(run(work)).rejects.toBeInstanceOf(ForbiddenError)
  expect(work).not.toHaveBeenCalled()
  host.port--
  await run(async channel => {
    await vi.advanceTimersByTimeAsync(300000)
    expect(channel.signal.aborted).toBe(true)
    expect(conn.destroy).toHaveBeenCalledTimes(2)
    expect(bastionConn.destroy).toHaveBeenCalledTimes(2)
  })
  expect(vi.getTimerCount()).toBe(0)
})

it('reclaims capacity after a failed open and refuses the ninth concurrent transfer', async () => {
  const { run, open } = setup()
  open.mockRejectedValueOnce(new Error('offline'))
  await expect(run(vi.fn())).rejects.toThrow('offline')
  const pending = Array.from({ length: 8 }, () => run(() => Promise.resolve(true)))
  await expect(run(vi.fn())).rejects.toMatchObject({ code: 'SFTP_CAPACITY_EXCEEDED' })
  await Promise.all(pending)
  await expect(run(() => Promise.resolve(true))).resolves.toBe(true)
})
