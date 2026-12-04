import { EventEmitter } from 'node:events'
import { createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import type { WebSocket } from 'ws'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configureCurrentSessionReader, type CurrentSessionState } from '../auth/current-session.js'
import { MAX_SOCKET_PENDING_BYTES } from '../../shared/bounded-websocket.js'
import { SshSessionRuntimeRegistry } from './ssh-session-runtime.registry.js'
import { SshGateway } from './ssh.gateway.js'

vi.mock('../../config/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }))
vi.mock('../../config/env.js', () => ({ env: { JWT_SECRET: 'download-review-fixture', PEM_ENCRYPTION_KEY: '0'.repeat(64) } }))

const identity: CurrentSessionState = { tenantId: 1, active: true, deletedAt: null, tenantActive: true,
  targetTenantActive: true, sessionVersion: 0, role: 'USER', isPlatformAdmin: false,
  canManageHosts: false, canViewLiveSessions: false }
const sockets: Array<{ readyState: number; close(): void }> = []
beforeEach(() => configureCurrentSessionReader(() => Promise.resolve(identity)))
afterEach(async () => {
  for (const socket of sockets.splice(0)) if (socket.readyState === 1) socket.close()
  await new Promise<void>(resolve => setImmediate(resolve))
  configureCurrentSessionReader(undefined)
})

type Reply = Record<string, unknown>
function fixture(supported = true, data = Buffer.from('real gateway → bounded download')) {
  const ws = Object.assign(new EventEmitter(), { readyState: 1, bufferedAmount: 0,
    send: vi.fn<(data: string | Buffer) => void>(), terminate: vi.fn(),
    close: vi.fn(() => { ws.readyState = 3; ws.emit('close') }) })
  sockets.push(ws)
  const reader = { size: data.length, close: vi.fn().mockResolvedValue(undefined),
    read: vi.fn((offset: number, length: number) => Promise.resolve({
      data: data.subarray(offset, offset + length), eof: offset + length >= data.length,
    })) }
  const files = { close: vi.fn(), openDownload: vi.fn().mockResolvedValue(reader) }
  const session = { close: vi.fn().mockResolvedValue(undefined), write: vi.fn(), resize: vi.fn(),
    sessionFiles: supported ? vi.fn().mockResolvedValue(files) : undefined,
    listDirectory: vi.fn().mockResolvedValue([]), sftpHome: vi.fn().mockResolvedValue('/') }
  const repo = {
    findHostWithCredentials: vi.fn().mockResolvedValue({ id: 20, tenantId: 1, name: 'fixture', ip: '127.0.0.1',
      port: 22, accessProtocol: 'SSH', deviceProfile: 'server_ssh', connectionMode: 'DIRECT',
      authType: 'PASSWORD', passwordEncrypted: 'fixture-encrypted', sshUser: 'probe', bastion: null }),
    hasEffectiveHostPermission: vi.fn().mockResolvedValue(true), getUserGroupIds: vi.fn().mockResolvedValue([]),
    canUseSessionFiles: vi.fn().mockResolvedValue(true),
    getSessionLimits: vi.fn().mockResolvedValue({ multiConnect: true, maxPerUser: null, maxPerTenant: null }),
    startSession: vi.fn().mockResolvedValue(123), findUserSnapshot: vi.fn().mockResolvedValue({ name: 'Fixture', email: 'fixture@test.invalid' }),
    updateSessionRoute: vi.fn().mockResolvedValue(undefined), endSession: vi.fn().mockResolvedValue(undefined),
  }
  const broker = { publishDimensions: vi.fn(), registerSessionTransport: vi.fn(), unregisterSessionTransport: vi.fn(),
    publishEnded: vi.fn(), publishOutput: vi.fn(), publishError: vi.fn(), canOwnerSendInput: vi.fn(() => true) }
  const tunnels = { closeForSession: vi.fn().mockResolvedValue(undefined), listForUser: vi.fn(() => []), autoStartForSession: vi.fn().mockResolvedValue({ ok: [], errors: [] }) }
  const publisher = { publish: vi.fn().mockResolvedValue(undefined), clearSession: vi.fn() }
  const audit = { logAdminEvent: vi.fn().mockResolvedValue(undefined) }
  const gateway = new SshGateway(repo as never, {} as never, tunnels as never, publisher as never,
    { shouldAuditSession: vi.fn().mockResolvedValue(true) } as never, broker as never, {} as never, {} as never,
    { publishEvent: vi.fn().mockResolvedValue(undefined) } as never,
    { openResolved: vi.fn().mockResolvedValue(session) } as never, new SshSessionRuntimeRegistry(), audit as never)
  const token = jwt.sign({ sub: '10', tenantId: 1, stage: 'authenticated', role: 'user', sessionVersion: 0,
    isPlatformAdmin: false, canManageHosts: false, canViewLiveSessions: false }, 'download-review-fixture')
  const messages = (): Reply[] => ws.send.mock.calls.map(([value]) => JSON.parse(value.toString()) as Reply)
  const emit = (message: Reply): void => { ws.emit('message', Buffer.from(JSON.stringify(message)), false) }
  const response = async (requestId: string): Promise<Reply> => {
    await vi.waitFor(() => expect(messages().some(message => message.requestId === requestId)).toBe(true))
    return messages().find(message => message.requestId === requestId)!
  }
  return { ws, session, repo, reader, files, audit, messages, emit, response,
    connect: () => gateway.handleConnection(ws as unknown as WebSocket, token, 20) }
}

describe('download protocol through the real SSH gateway and download manager', () => {
  it('advertises support, strips the envelope and returns exact bounded bytes/hash with bound audit context', async () => {
    const data = Buffer.from(Array.from({ length: 70_000 }, (_, index) => index % 256))
    const f = fixture(true, data)
    await f.connect()
    expect(f.messages()).toContainEqual(expect.objectContaining({ type: 'connected', sessionId: 123, sftpDownloadSupported: true }))
    f.emit({ type: 'sftp_download', requestId: 'start', operation: 'start', path: '/fixture.bin' })
    const start = await f.response('start')
    expect(start).toMatchObject({ type: 'sftp_result', ok: true, size: data.length, offset: 0 })
    f.emit({ type: 'sftp_download', requestId: 'first', operation: 'next', downloadId: start.downloadId, offset: 0 })
    const first = await f.response('first')
    expect(first).toMatchObject({ ok: true, offset: 65_536, eof: false })
    expect(Buffer.from(String(first.data), 'base64')).toEqual(data.subarray(0, 65_536))
    f.emit({ type: 'sftp_download', requestId: 'last', operation: 'next', downloadId: start.downloadId, offset: 65_536 })
    const last = await f.response('last')
    expect(last).toMatchObject({ ok: true, offset: data.length, eof: true, hash: createHash('sha256').update(data).digest('hex') })
    expect(Buffer.from(String(last.data), 'base64')).toEqual(data.subarray(65_536))
    expect(f.repo.canUseSessionFiles).toHaveBeenCalledWith(20, 1, 10, 0)
    const auditRows = f.audit.logAdminEvent.mock.calls.map(([value]) => {
      const entry = value as { details: string; adminId: number; targetId: number }
      return { ...entry, details: JSON.parse(entry.details) as Reply }
    })
    expect(auditRows.some(entry => entry.adminId === 10 && entry.targetId === 20
      && entry.details.sessionId === 123 && entry.details.success === true)).toBe(true)
    expect(f.files.close).toHaveBeenCalledTimes(1)
    expect(f.session.close).not.toHaveBeenCalled()
  })

  it.each(['sessionId', 'hostId', 'tenantId'])('rejects a forged %s without opening a remote channel', async field => {
    const f = fixture(); await f.connect()
    f.emit({ type: 'sftp_download', requestId: 'forged', operation: 'start', path: '/fixture.bin', [field]: 999 })
    expect(await f.response('forged')).toMatchObject({ ok: false, code: 'FILE_DOWNLOAD_INVALID' })
    expect(f.session.sessionFiles).not.toHaveBeenCalled()
    expect(f.repo.findHostWithCredentials).toHaveBeenCalledTimes(1)
    expect(f.repo.findHostWithCredentials).toHaveBeenCalledWith(20, 1)
  })

  it('ignores invalid request IDs and rejects unsupported operations through the protocol', async () => {
    const f = fixture(); await f.connect()
    for (const requestId of ['', 'x'.repeat(101), 123]) f.emit({ type: 'sftp_download', requestId, operation: 'start', path: '/fixture.bin' })
    f.emit({ type: 'sftp_download', requestId: 'invalid-operation', operation: 'delete', path: '/fixture.bin' })
    expect(await f.response('invalid-operation')).toMatchObject({ ok: false, code: 'FILE_DOWNLOAD_INVALID' })
    expect(f.messages().filter(message => message.type === 'sftp_result')).toHaveLength(1)
    expect(f.session.sessionFiles).not.toHaveBeenCalled()
  })

  it('cancels only the file operation and leaves terminal input working', async () => {
    const f = fixture(); await f.connect()
    f.emit({ type: 'sftp_download', requestId: 'start', operation: 'start', path: '/fixture.bin' })
    const start = await f.response('start')
    f.emit({ type: 'sftp_download', requestId: 'cancel', operation: 'cancel', downloadId: start.downloadId })
    expect(await f.response('cancel')).toMatchObject({ ok: true, cancelled: true })
    f.emit({ type: 'sftp_download', requestId: 'late', operation: 'next', downloadId: start.downloadId, offset: 0 })
    expect(await f.response('late')).toMatchObject({ ok: false, code: 'FILE_DOWNLOAD_UNAVAILABLE' })
    const input = Buffer.from('terminal still alive\n'); f.ws.emit('message', input, true)
    expect(f.session.write).toHaveBeenCalledWith(input)
    expect(f.files.close).toHaveBeenCalledTimes(1)
    expect(f.session.close).not.toHaveBeenCalled()
  })

  it('rechecks the current ACL before delivering a chunk', async () => {
    const f = fixture(); await f.connect()
    f.emit({ type: 'sftp_download', requestId: 'start', operation: 'start', path: '/fixture.bin' })
    const start = await f.response('start'); f.repo.canUseSessionFiles.mockResolvedValue(false)
    f.emit({ type: 'sftp_download', requestId: 'revoked', operation: 'next', downloadId: start.downloadId, offset: 0 })
    expect(await f.response('revoked')).toMatchObject({ ok: false, code: 'FILE_ACCESS_DENIED' })
    expect(f.reader.read).not.toHaveBeenCalled()
    expect(f.files.close).toHaveBeenCalledTimes(1)
  })

  it('advertises capability false and refuses download when the SSH handle has no file channel', async () => {
    const f = fixture(false); await f.connect()
    expect(f.messages()).toContainEqual(expect.objectContaining({ type: 'connected', sftpDownloadSupported: false }))
    f.emit({ type: 'sftp_download', requestId: 'unavailable', operation: 'start', path: '/fixture.bin' })
    expect(await f.response('unavailable')).toMatchObject({ ok: false, code: 'FILE_DOWNLOAD_UNAVAILABLE' })
    expect(f.files.openDownload).not.toHaveBeenCalled()
  })

  it('refuses file backpressure without closing the terminal or retaining a download', async () => {
    const f = fixture(true, Buffer.alloc(70_000, 7)); await f.connect()
    f.emit({ type: 'sftp_download', requestId: 'start', operation: 'start', path: '/fixture.bin' })
    const start = await f.response('start'); f.ws.bufferedAmount = MAX_SOCKET_PENDING_BYTES / 2
    f.emit({ type: 'sftp_download', requestId: 'saturated', operation: 'next', downloadId: start.downloadId, offset: 0 })
    const response = await f.response('saturated')
    expect(response).toMatchObject({ ok: false, code: 'FILE_BUSY' })
    expect(response).not.toHaveProperty('data')
    expect(f.ws.close).not.toHaveBeenCalled()
    expect(f.session.close).not.toHaveBeenCalled()
    expect(f.files.close).toHaveBeenCalledTimes(1)
    f.ws.bufferedAmount = 0
    f.emit({ type: 'sftp_download', requestId: 'after-pressure', operation: 'next', downloadId: start.downloadId, offset: 0 })
    expect(await f.response('after-pressure')).toMatchObject({ ok: false, code: 'FILE_DOWNLOAD_UNAVAILABLE' })
    expect(f.reader.read).toHaveBeenCalledTimes(1)
  })

  it('refuses the fifth file request while four directory operations are pending, then recovers', async () => {
    const f = fixture(); await f.connect()
    let release: (() => void) | undefined
    const pending = new Promise<never[]>(resolve => { release = () => resolve([]) })
    f.session.listDirectory.mockImplementation(() => pending)
    for (let index = 0; index < 4; index++) f.emit({ type: 'sftp_list', requestId: `list-${index}`, path: '/' })
    f.emit({ type: 'sftp_download', requestId: 'busy', operation: 'start', path: '/fixture.bin' })
    expect(await f.response('busy')).toMatchObject({ ok: false, code: 'FILE_BUSY' })
    expect(f.session.sessionFiles).not.toHaveBeenCalled()
    release!(); await f.response('list-3')
    f.emit({ type: 'sftp_download', requestId: 'recovered', operation: 'start', path: '/fixture.bin' })
    expect(await f.response('recovered')).toMatchObject({ ok: true, offset: 0 })
  })
})
