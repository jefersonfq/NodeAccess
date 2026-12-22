import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { posix } from 'node:path'
import type { SftpTransfer } from '@prisma/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SftpTransferService } from './sftp-transfer.service.js'
import { sftpPrincipal } from './sftp-principal.js'
import { assertTransferTransition, transferDigest } from './sftp-transfer-state.js'
import type { CreateTransfer, TransferPatch, TransferScope } from './sftp-transfer.repository.js'
import { NotFoundError } from '../../shared/errors.js'

vi.mock('../auth/current-session.js', () => ({ assertCurrentUserSession: vi.fn(() => Promise.resolve()) }))
const principal = { sub: '2', tenantId: 3, role: 'user' as const, isPlatformAdmin: false, canManageHosts: false, canViewLiveSessions: false, sessionVersion: 1, sid: randomUUID() }
const run = <T>(work: () => Promise<T>) => sftpPrincipal.run(principal, work)
type Node = { data: Buffer; directory: boolean; symlink?: boolean; mode: number; uid: number }
type Done = (error: Error | null, value?: unknown) => void
const status = (code: number) => Object.assign(new Error('remote status'), { code })

function fixture() {
  const files = new Map<string, Node>([
    ['/', { directory: true, mode: 0o755, uid: 0, data: Buffer.alloc(0) }],
    ['/home', { directory: true, mode: 0o755, uid: 0, data: Buffer.alloc(0) }],
    ['/home/test', { directory: true, mode: 0o755, uid: 1000, data: Buffer.alloc(0) }],
  ])
  const rows = new Map<string, SftpTransfer>(), events: string[] = [], writes: Array<{ path: string; bytes: number }> = []
  const chunks = new Map<string, Array<{ index: number; offset: number; size: number; hash: string }>>()
  const links: string[] = [], abort = new AbortController()
  let handleNumber = 0
  const handles = new Map<string, string>()
  const hooks: { write?: (path: string) => Promise<void>; link?: (source: string, destination: string) => Promise<'lost' | 'reject' | void>; failEvent?: string; unsupported?: boolean; mkdirLost?: boolean; closeLost?: boolean; realpathLost?: boolean } = {}
  const repository = {
    create(input: CreateTransfer) {
      const previous = [...rows.values()].find(row => row.idempotencyKeyHash === input.idempotencyKeyHash)
      if (previous) return Promise.resolve(structuredClone(previous))
      const row = { ...input, id: randomUUID(), state: 'created', revision: 0, cancelRequested: false, finalPath: null,
        tempDirectory: null, markerHash: null, contentHash: null, confirmedBytes: 0, route: null, cleanup: 'none',
        writerState: 'none', claimOwner: null, slotHeld: false, reservationReleasedAt: null, errorCode: null,
        createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000) } as SftpTransfer
      rows.set(row.id, row)
      return Promise.resolve(structuredClone(row))
    },
    get(id: string, scope: TransferScope) {
      const row = rows.get(id)
      if (!row || row.tenantId !== scope.tenantId || row.actorId !== scope.actorId || row.hostId !== scope.hostId) throw new NotFoundError()
      return Promise.resolve(structuredClone(row))
    },
    chunks(id: string) { return Promise.resolve(structuredClone(chunks.get(id) ?? [])) },
    change(id: string, scope: TransferScope, revision: number, patch: TransferPatch, options: { kind: string; slot?: string; releaseReservation?: boolean; claimOwner?: string; chunk?: { index: number; offset: number; size: number; hash: string } }) {
      if (hooks.failEvent === options.kind) { delete hooks.failEvent; throw new Error('database unavailable') }
      const row = rows.get(id)!
      expect(row.authBinding).toBe(scope.authBinding)
      expect(row.revision).toBe(revision)
      assertTransferTransition(row.state, patch.state ?? row.state)
      if (row.slotHeld && !patch.cancelRequested) expect(options.claimOwner).toBe(row.claimOwner)
      Object.assign(row, structuredClone(patch), { revision: row.revision + 1, updatedAt: new Date() })
      if (options.slot) { row.slotHeld = options.slot === 'acquire'; if (!row.slotHeld) row.claimOwner = null }
      if (options.releaseReservation) row.reservationReleasedAt ??= new Date()
      if (options.chunk) chunks.set(id, [...(chunks.get(id) ?? []), structuredClone(options.chunk)])
      events.push(options.kind)
      return Promise.resolve(structuredClone(row))
    },
  }
  function entry(path: string) { const value = files.get(path); if (!value) throw status(2); return value }
  function respond(done: Done, action: () => unknown) { queueMicrotask(() => { try { done(null, action()) } catch (error) { done(error as Error) } }) }
  const sftp = {
    realpath(path: string, done: Done) { if (hooks.realpathLost) { abort.abort(); return }; respond(done, () => path === '.' ? '/home/test' : path) },
    lstat(path: string, done: Done) { respond(done, () => { const value = entry(path); return { uid: value.uid, mode: value.mode, size: value.data.length,
      isDirectory: () => value.directory, isFile: () => !value.directory && !value.symlink, isSymbolicLink: () => value.symlink === true } }) },
    readdir(path: string, done: Done) { respond(done, () => [...files.keys()].filter(key => key !== path && posix.dirname(key) === path).map(key => ({ filename: posix.basename(key) }))) },
    mkdir(path: string, attrs: { mode: number }, done: Done) {
      if (hooks.mkdirLost) { files.set(path, { data: Buffer.alloc(0), directory: true, mode: attrs.mode, uid: 1000 }); abort.abort(); return }
      respond(done, () => { if (files.has(path)) throw status(4); files.set(path, { data: Buffer.alloc(0), directory: true, mode: attrs.mode, uid: 1000 }) })
    },
    open(path: string, flags: string, attrs: { mode: number }, done: Done) { respond(done, () => {
      if (flags === 'wx') { if (files.has(path)) throw status(4); files.set(path, { data: Buffer.alloc(0), directory: false, mode: attrs.mode, uid: 1000 }) }
      else entry(path)
      const handle = String(++handleNumber); handles.set(handle, path); return Buffer.from(handle)
    }) },
    close(handle: Buffer, done: Done) {
      if (hooks.closeLost && handles.get(handle.toString())?.endsWith('/content')) { handles.delete(handle.toString()); abort.abort(); return }
      respond(done, () => { handles.delete(handle.toString()) })
    },
    write(handle: Buffer, bytes: Buffer, start: number, length: number, offset: number, done: Done) {
      const path = handles.get(handle.toString())!, value = entry(path)
      const next = Buffer.alloc(Math.max(value.data.length, offset + length)); value.data.copy(next); bytes.copy(next, offset, start, start + length); value.data = next
      writes.push({ path, bytes: length })
      void Promise.resolve(hooks.write?.(path)).then(() => done(null), error => done(error as Error))
    },
    read(handle: Buffer, buffer: Buffer, start: number, length: number, offset: number, done: Done) { respond(done, () => {
      const bytes = entry(handles.get(handle.toString())!).data.subarray(offset, offset + length)
      bytes.copy(buffer, start); return bytes.length
    }) },
    ext_openssh_hardlink(source: string, destination: string, done: Done) {
      if (hooks.unsupported) throw new Error('Server does not support this extended request')
      links.push(destination)
      void Promise.resolve(hooks.link?.(source, destination)).then(result => {
        if (result === 'reject') { done(status(4)); return }
        if (files.has(destination)) { done(status(4)); return }
        files.set(destination, entry(source))
        if (result === 'lost') { abort.abort(); return }
        done(null)
      }, error => done(error as Error))
    },
    unlink(path: string, done: Done) { respond(done, () => { entry(path); files.delete(path) }) },
    rmdir(path: string, done: Done) { respond(done, () => { if ([...files.keys()].some(key => key.startsWith(path + '/'))) throw status(4); files.delete(path) }) },
  }
  const route = { type: 'direct', hostFingerprint: 'a'.repeat(64) }
  const channel = { sftp, route, signal: abort.signal, abort: () => abort.abort(), authorize: vi.fn(() => Promise.resolve()) }
  const service = new SftpTransferService(repository as never, { authorizeTransferHost: vi.fn(() => Promise.resolve()),
    withTransferChannel: vi.fn(async (_host: number, _user: number, _tenant: number, _role: string, work: (value: unknown) => Promise<unknown>) => work(channel)),
  } as never)
  const create = (size: number, name = 'file.bin') => run(() => service.create(7, { directory: '/home/test', name, size }, randomUUID()))
  const receive = (row: SftpTransfer, chunks: Buffer[]) => run(() => service.receive(7, row.id, row.revision, () => Promise.resolve(Readable.from(chunks))))
  const publish = (row: SftpTransfer, keepBoth = false) => run(() => service.publish(7, row.id, row.revision, undefined, keepBoth))
  return { service, files, rows, writes, links, events, hooks, route, channel, create, receive, publish }
}
beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.useRealTimers())

describe('durable upload behavior (controlled repository and SFTP)', () => {
  it('trims trailing directory separators without accepting ambiguous all-separator paths', async () => {
    const s = fixture()
    const createIn = (directory: string) => run(() => s.service.create(7, { directory, name: 'file', size: 0 }, randomUUID()))
    expect((await createIn('/home/test///')).directory).toBe('/home/test')
    expect((await createIn('/')).directory).toBe('/')
    await expect(createIn('////')).rejects.toMatchObject({ code: 'SFTP_INVALID_TRANSFER' })
    await expect(createIn('/'.repeat(4096) + 'invalid')).rejects.toMatchObject({ code: 'SFTP_INVALID_TRANSFER' })
  })
  it('resumes only a verified closed prefix and replays a committed chunk without remote effects', async () => {
    const s = fixture(), bytes = Buffer.alloc(1024 * 1024 + 3, 7), initial = await s.create(bytes.length)
    let row = await run(() => s.service.prepareChunks(7, initial.id, initial.revision))
    expect(row).toMatchObject({ state: 'paused', slotHeld: false, writerState: 'closed' })
    const first = bytes.subarray(0, 1024 * 1024)
    row = await run(() => s.service.receiveChunk(7, row.id, row.revision, 0, 0, transferDigest(first), first))
    const writes = s.writes.length, revision = row.revision
    row = await run(() => s.service.receiveChunk(7, row.id, 0, 0, 0, transferDigest(first), first))
    expect(s.writes).toHaveLength(writes); expect(row.revision).toBe(revision)
    await expect(run(() => s.service.receiveChunk(7, row.id, row.revision, 0, 0, transferDigest(Buffer.from('bad')), Buffer.from('bad')))).rejects.toMatchObject({ code: 'SFTP_IDEMPOTENCY_CONFLICT' })
    const second = bytes.subarray(first.length)
    row = await run(() => s.service.receiveChunk(7, row.id, row.revision, 1, first.length, transferDigest(second), second))
    row = await run(() => s.service.finishChunks(7, row.id, row.revision))
    expect(row).toMatchObject({ state: 'ready', contentHash: transferDigest(bytes), confirmedBytes: bytes.length })
    expect(s.files.has('/home/test/file.bin')).toBe(false)
    expect((await s.publish(row)).state).toBe('completed')
  })
  it.each(['prefix', 'suffix'])('refuses an altered %s before appending any new chunk', async alteration => {
    const s = fixture(), first = Buffer.alloc(1024 * 1024, 1), initial = await s.create(first.length + 1)
    let row = await run(() => s.service.prepareChunks(7, initial.id, initial.revision))
    row = await run(() => s.service.receiveChunk(7, row.id, row.revision, 0, 0, transferDigest(first), first))
    const node = s.files.get(row.tempDirectory + '/content')!
    node.data = alteration === 'prefix' ? Buffer.alloc(first.length, 2) : Buffer.concat([node.data, Buffer.from('z')])
    const before = s.writes.length
    row = await run(() => s.service.receiveChunk(7, row.id, row.revision, 1, first.length, transferDigest(Buffer.from('x')), Buffer.from('x')))
    expect(row.state).toBe('failed'); expect(s.writes).toHaveLength(before)
    expect(node.data.length).toBe(alteration === 'prefix' ? first.length : first.length + 1)
  })
  it('retains uncertainty if a chunk write closes but its durable confirmation fails', async () => {
    const s = fixture(), initial = await s.create(1)
    const prepared = await run(() => s.service.prepareChunks(7, initial.id, initial.revision))
    s.hooks.failEvent = 'chunk-confirmed'
    const result = await run(() => s.service.receiveChunk(7, prepared.id, prepared.revision, 0, 0, transferDigest(Buffer.from('x')), Buffer.from('x')))
    expect(result).toMatchObject({ state: 'unknown', confirmedBytes: 0, slotHeld: true, reservationReleasedAt: null })
    expect(await run(() => s.service.confirmedChunks(7, result.id))).toEqual([])
  })
  it('finishes an empty resumable file without accepting empty chunks', async () => {
    const s = fixture(), initial = await s.create(0)
    const prepared = await run(() => s.service.prepareChunks(7, initial.id, initial.revision))
    await expect(run(() => s.service.receiveChunk(7, prepared.id, prepared.revision, 0, 0, transferDigest(Buffer.alloc(0)), Buffer.alloc(0)))).rejects.toMatchObject({ code: 'SFTP_CONTENT_MISMATCH' })
    expect(await run(() => s.service.finishChunks(7, prepared.id, prepared.revision))).toMatchObject({ state: 'ready', contentHash: transferDigest(Buffer.alloc(0)) })
  })
  it('retains reservations and persists unknown when inspection loses its ACK before any mutation', async () => {
    const s = fixture(), row = await s.create(1)
    s.hooks.realpathLost = true
    expect(await s.receive(row, [Buffer.from('x')])).toMatchObject({ state: 'unknown', slotHeld: true, reservationReleasedAt: null })
    expect([...s.files.keys()]).toEqual(['/', '/home', '/home/test'])
  })
  it('keeps the final path absent until publication and cleans only its private temporary', async () => {
    const s = fixture(), bytes = Buffer.from('verified content'), initial = await s.create(bytes.length)
    const ready = await s.receive(initial, [bytes])
    expect(ready).toMatchObject({ state: 'ready', contentHash: transferDigest(bytes), slotHeld: false })
    expect(s.files.has('/home/test/file.bin')).toBe(false)
    const completed = await s.publish(ready)
    expect(completed.state).toBe('completed')
    expect(s.files.get('/home/test/file.bin')?.data).toEqual(bytes)
    const count = s.links.length
    expect((await s.publish(ready)).state).toBe('completed')
    expect(s.links).toHaveLength(count)
    const cleaned = await run(() => s.service.cleanup(7, completed.id, completed.revision))
    expect(cleaned).toMatchObject({ state: 'completed', cleanup: 'removed', slotHeld: false })
    expect(cleaned.reservationReleasedAt).toBeInstanceOf(Date)
    expect(await run(() => s.service.inspect(7, cleaned.id, cleaned.revision))).toMatchObject({ state: 'completed', publicationConfirmed: true, reservationsRetained: false, destination: 'not_observed' })
    expect(s.files.has(ready.tempDirectory!)).toBe(false)
    expect(s.files.get('/home/test/file.bin')?.data).toEqual(bytes)
  })

  it.each([0, 1])('rejects bytes beyond a reservation of %i before any payload write', async size => {
    const s = fixture(), row = await s.create(size), failed = await s.receive(row, [Buffer.alloc(size + 1)])
    expect(failed).toMatchObject({ state: 'failed', errorCode: 'SFTP_CONTENT_MISMATCH', slotHeld: false })
    expect(s.writes.filter(write => write.path.endsWith('/content'))).toHaveLength(0)
    expect(s.files.has('/home/test/file.bin')).toBe(false)
  })

  it('publishes an empty regular file with a real hash', async () => {
    const s = fixture(), ready = await s.receive(await s.create(0), [])
    expect(ready.contentHash).toBe(transferDigest(Buffer.alloc(0)))
    expect((await s.publish(ready)).state).toBe('completed')
    expect(s.files.get('/home/test/file.bin')?.data.length).toBe(0)
  })

  it('rejects truncated input without a final destination', async () => {
    const s = fixture(), failed = await s.receive(await s.create(5), [Buffer.from('abc')])
    expect(failed.state).toBe('failed')
    expect(s.files.has('/home/test/file.bin')).toBe(false)
  })

  it.each(['file', 'directory', 'symlink'])('keep-both preserves an existing %s and publishes another name', async type => {
    const s = fixture(), old = { data: Buffer.from('foreign'), directory: type === 'directory', symlink: type === 'symlink', mode: 0o755, uid: 1000 }
    s.files.set('/home/test/file.bin', old)
    const ready = await s.receive(await s.create(3), [Buffer.from('new')])
    const published = await s.publish(ready, true)
    expect(published).toMatchObject({ state: 'completed', finalPath: '/home/test/file (1).bin' })
    expect(s.files.get('/home/test/file.bin')).toBe(old)
    expect(old.data.toString()).toBe('foreign')
  })

  it('does not reinterpret generic hardlink failure as conflict or auto-publish another name', async () => {
    const s = fixture(), ready = await s.receive(await s.create(3), [Buffer.from('new')])
    s.hooks.link = (_source, destination) => {
      if (destination === '/home/test/file.bin') {
        s.files.set(destination, { data: Buffer.from('foreign'), directory: false, uid: 1000, mode: 0o600 })
        return Promise.resolve('reject' as const)
      }
      return Promise.resolve()
    }
    expect(await s.publish(ready, true)).toMatchObject({ state: 'failed', errorCode: 'SFTP_REMOTE_STATUS_4' })
    expect(s.files.get('/home/test/file.bin')?.data.toString()).toBe('foreign')
    expect(s.files.has('/home/test/file (1).bin')).toBe(false)
  })

  it('lost publication ACK retains unknown, the final file and all reservations', async () => {
    const s = fixture(), ready = await s.receive(await s.create(3), [Buffer.from('new')])
    s.hooks.link = (_source, destination) => Promise.resolve(destination === '/home/test/file.bin' ? 'lost' : undefined)
    const unknown = await s.publish(ready)
    expect(unknown).toMatchObject({ state: 'unknown', slotHeld: true, reservationReleasedAt: null })
    expect(s.files.get('/home/test/file.bin')?.data.toString()).toBe('new')
    const count = s.links.length
    await expect(s.publish(unknown)).rejects.toMatchObject({ code: 'SFTP_OPERATION_IN_PROGRESS' })
    await expect(run(() => s.service.cleanup(7, unknown.id, unknown.revision))).rejects.toMatchObject({ code: 'SFTP_RESULT_UNKNOWN' })
    expect(s.links).toHaveLength(count)
  })

  it('ACK followed by database failure cannot become a fabricated failure or delete the destination', async () => {
    const s = fixture(), ready = await s.receive(await s.create(3), [Buffer.from('new')])
    s.hooks.failEvent = 'publication-confirmed'
    expect(await s.publish(ready)).toMatchObject({ state: 'unknown', slotHeld: true })
    expect(s.files.get('/home/test/file.bin')?.data.toString()).toBe('new')
    expect(s.events).not.toContain('publication-confirmed')
  })

  it('lost read-handle close before publishing is unknown even though no hardlink was emitted', async () => {
    const s = fixture(), ready = await s.receive(await s.create(3), [Buffer.from('new')])
    s.hooks.closeLost = true
    expect(await s.publish(ready)).toMatchObject({ state: 'unknown', writerState: 'unknown', slotHeld: true, reservationReleasedAt: null })
    expect(s.files.has('/home/test/file.bin')).toBe(false)
  })

  it('observes cancellation before the next payload block, then closes the writer', async () => {
    const s = fixture(), row = await s.create(128 * 1024)
    s.hooks.write = async path => {
      if (path.endsWith('/content')) { const current = s.rows.get(row.id)!; await run(() => s.service.cancel(7, row.id, current.revision)) }
    }
    expect(await s.receive(row, [Buffer.alloc(128 * 1024)])).toMatchObject({ state: 'cancelled', writerState: 'closed', slotHeld: false })
    expect(s.writes.filter(write => write.path.endsWith('/content')).reduce((sum, write) => sum + write.bytes, 0)).toBe(64 * 1024)
    expect(s.files.has('/home/test/file.bin')).toBe(false)
  })

  it('a cancellation after hardlink emission does not undo confirmed publication', async () => {
    const s = fixture(), ready = await s.receive(await s.create(3), [Buffer.from('new')])
    s.hooks.link = async (_source, destination) => {
      if (destination === '/home/test/file.bin') { const current = s.rows.get(ready.id)!; await run(() => s.service.cancel(7, ready.id, current.revision)) }
    }
    expect(await s.publish(ready)).toMatchObject({ state: 'completed', cancelRequested: true })
    expect(s.files.has('/home/test/file.bin')).toBe(true)
  })

  it('refuses cleanup after marker substitution, preserving the published destination', async () => {
    const s = fixture(), ready = await s.receive(await s.create(3), [Buffer.from('new')]), completed = await s.publish(ready)
    s.files.get(posix.join(ready.tempDirectory!, 'owner'))!.data = Buffer.alloc(64, 99)
    const result = await run(() => s.service.cleanup(7, completed.id, completed.revision))
    expect(result).toMatchObject({ state: 'completed', cleanup: 'unknown', slotHeld: true, reservationReleasedAt: null })
    expect(s.files.has(ready.tempDirectory!)).toBe(true)
    expect(s.files.get('/home/test/file.bin')?.data.toString()).toBe('new')
  })

  it('does not continue a transfer under a new login or silently switch its route', async () => {
    const s = fixture(), ready = await s.receive(await s.create(3), [Buffer.from('new')])
    await expect(sftpPrincipal.run({ ...principal, sid: randomUUID() }, () => s.service.publish(7, ready.id, ready.revision))).rejects.toMatchObject({ code: 'SFTP_SESSION_CHANGED' })
    s.route.hostFingerprint = 'b'.repeat(64)
    expect(await s.publish(ready)).toMatchObject({ state: 'failed', errorCode: 'SFTP_ROUTE_CHANGED', reservationReleasedAt: null })
    expect(s.files.has('/home/test/file.bin')).toBe(false)
  })

  it('bounds waiting for the first multipart file and releases a claim with no remote effects', async () => {
    vi.useFakeTimers()
    const s = fixture(), row = await s.create(1)
    let signal: AbortSignal | undefined
    const pending = run(() => s.service.receive(7, row.id, row.revision, async (_size, value) => { signal = value; return new Promise(() => {}) }))
    await vi.advanceTimersByTimeAsync(30_001)
    expect(await pending).toMatchObject({ state: 'failed', errorCode: 'SFTP_CONTENT_TIMEOUT', slotHeld: false })
    expect(signal?.aborted).toBe(true)
    expect(s.files.size).toBe(3)
    expect(s.rows.get(row.id)?.reservationReleasedAt).toBeInstanceOf(Date)
  })

  it('lost mkdir ACK cannot release a potentially existing temporary', async () => {
    const s = fixture(), row = await s.create(1)
    s.hooks.mkdirLost = true
    const result = await s.receive(row, [Buffer.from('a')])
    expect(result).toMatchObject({ state: 'unknown', slotHeld: true, reservationReleasedAt: null })
    expect(s.files.has(result.tempDirectory!)).toBe(true)
  })

  it('unsupported public hardlink capability never publishes by rename or overwrite', async () => {
    const s = fixture(); s.hooks.unsupported = true
    const result = await s.receive(await s.create(1), [Buffer.from('a')])
    expect(result).toMatchObject({ state: 'failed', errorCode: 'SFTP_CAPABILITY_UNSUPPORTED', slotHeld: false })
    expect(s.files.has('/home/test/file.bin')).toBe(false)
  })
})
