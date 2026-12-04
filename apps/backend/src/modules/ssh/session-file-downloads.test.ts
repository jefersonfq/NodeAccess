import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SessionFileDownloads } from './session-file-downloads.js'
import type { FileSession } from './session-file-utilities.js'
import type { SessionFiles } from './session-files.js'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}
function fixture(data = Buffer.from('hello'), manager = new SessionFileDownloads(), sessionId = 1) {
  const reader = { size: data.length, read: vi.fn((offset: number, length: number) => {
    const chunk = data.subarray(offset, offset + length)
    return Promise.resolve({ data: chunk, eof: offset + chunk.length === data.length })
  }), close: vi.fn().mockResolvedValue(undefined) }
  const files = { openDownload: vi.fn().mockResolvedValue(reader), close: vi.fn() }
  const source = { sessionId, hostId: 10, userId: 2, tenantId: 3,
    hostName: 'synthetic', username: 'test', ip: '192.0.2.1', port: 22,
    files: vi.fn().mockResolvedValue(files),
    authorize: vi.fn().mockResolvedValue(undefined), audit: vi.fn<FileSession['audit']>().mockResolvedValue(undefined), notify: vi.fn() } satisfies FileSession
  manager.register(source)
  return { manager, source, files, reader, data }
}
afterEach(() => { vi.useRealTimers() })
describe('session file downloads', () => {
  it('reads binary/Unicode in bounded chunks, hashes actual bytes and closes only its channel', async () => {
    const f = fixture(Buffer.concat([Buffer.alloc(65_536, 0xff), Buffer.from('olá\u0000文件')]))
    const start = await f.manager.execute(1, { operation: 'start', path: '/tmp/file' })
    const first = await f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 })
    const last = await f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: first.offset })
    expect(first.eof).toBe(false); expect(last.eof).toBe(true)
    expect(Buffer.concat([Buffer.from(first.data!, 'base64'), Buffer.from(last.data!, 'base64')])).toEqual(f.data)
    expect(last.hash).toBe(createHash('sha256').update(f.data).digest('hex'))
    expect(f.reader.read.mock.calls.every(([, count]) => count === 65_536)).toBe(true)
    expect(f.files.close).toHaveBeenCalledOnce()
    expect(f.source.audit).toHaveBeenCalledWith(expect.objectContaining({ operation: 'download', state: 'started' }))
    expect(f.source.audit).toHaveBeenCalledWith(expect.objectContaining({ success: true, deliveryVerified: false, size: f.data.length }))
    expect(JSON.stringify(vi.mocked(f.source.audit).mock.calls)).not.toContain(first.data!)
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: last.offset })).rejects.toThrow('FILE_DOWNLOAD_UNAVAILABLE')
  })
  it('completes an empty file with the empty SHA-256', async () => {
    const f = fixture(Buffer.alloc(0))
    const start = await f.manager.execute(1, { operation: 'start', path: '/empty' })
    expect(await f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 }))
      .toMatchObject({ eof: true, data: '', offset: 0, hash: createHash('sha256').digest('hex') })
  })
  it('claims a session before asynchronous authorization and releases after failure', async () => {
    const f = fixture(); const auth = deferred<void>()
    vi.mocked(f.source.authorize).mockReturnValueOnce(auth.promise)
    const pending = f.manager.execute(1, { operation: 'start', path: '/file' })
    await expect(f.manager.execute(1, { operation: 'start', path: '/other' })).rejects.toThrow('FILE_BUSY')
    auth.reject(new Error('sensitive denial'))
    await expect(pending).rejects.toThrow('FILE_ACCESS_DENIED')
    expect(f.files.openDownload).not.toHaveBeenCalled()
    await expect(f.manager.execute(1, { operation: 'start', path: '/file' })).resolves.toHaveProperty('downloadId')
    f.manager.unregister(1)
  })
  it('limits global slots to eight and releases slots on cancel', async () => {
    const manager = new SessionFileDownloads()
    const fixtures = Array.from({ length: 9 }, (_, index) => fixture(Buffer.from('x'), manager, index + 1))
    const starts = await Promise.all(fixtures.slice(0, 8).map(f => manager.execute(f.source.sessionId, { operation: 'start', path: '/file' })))
    await expect(manager.execute(9, { operation: 'start', path: '/file' })).rejects.toThrow('FILE_BUSY')
    await manager.execute(1, { operation: 'cancel', downloadId: starts[0].downloadId })
    await expect(manager.execute(9, { operation: 'start', path: '/file' })).resolves.toHaveProperty('downloadId')
    fixtures.forEach(f => manager.unregister(f.source.sessionId))
  })
  it('does not let wrong ids, forged fields or out-of-order offsets alter another operation', async () => {
    const f = fixture(Buffer.alloc(70_000))
    const other = fixture(Buffer.from('other'), f.manager, 2)
    const start = await f.manager.execute(1, { operation: 'start', path: '/file' })
    const second = await f.manager.execute(2, { operation: 'start', path: '/other' })
    await expect(f.manager.execute(2, { operation: 'cancel', downloadId: start.downloadId })).rejects.toThrow('FILE_DOWNLOAD_UNAVAILABLE')
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 1 })).rejects.toThrow('FILE_DOWNLOAD_INVALID')
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0, hostId: 10 } as never)).rejects.toThrow('FILE_DOWNLOAD_INVALID')
    expect(f.reader.read).not.toHaveBeenCalled(); expect(other.files.close).not.toHaveBeenCalled()
    await f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 })
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 })).rejects.toThrow('FILE_DOWNLOAD_INVALID')
    await expect(f.manager.execute(2, { operation: 'next', downloadId: second.downloadId, offset: 0 })).resolves.toHaveProperty('eof', true)
    f.manager.unregister(1)
  })
  it('cancels a read in flight without delivering partial bytes or success', async () => {
    const f = fixture(); const reading = deferred<{ data: Buffer; eof: boolean }>()
    f.reader.read.mockReturnValue(reading.promise)
    const start = await f.manager.execute(1, { operation: 'start', path: '/file' })
    const pending = f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 })
    await vi.waitFor(() => expect(f.reader.read).toHaveBeenCalled())
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 })).rejects.toThrow('FILE_BUSY')
    await f.manager.execute(1, { operation: 'cancel', downloadId: start.downloadId })
    await expect(pending).rejects.toThrow('FILE_CANCELLED')
    reading.resolve({ data: Buffer.from('hello'), eof: true })
    expect(f.files.close).toHaveBeenCalledOnce()
    expect(vi.mocked(f.source.audit).mock.calls.some(([event]) => event.success === true)).toBe(false)
  })
  it('closes a channel acquired after unregister and never opens a reader', async () => {
    const f = fixture(); const opening = deferred<SessionFiles>()
    vi.mocked(f.source.files).mockReturnValue(opening.promise)
    const pending = f.manager.execute(1, { operation: 'start', path: '/file' })
    await vi.waitFor(() => expect(f.source.files).toHaveBeenCalled())
    f.manager.unregister(1)
    await expect(pending).rejects.toThrow('FILE_CANCELLED')
    opening.resolve(f.files as unknown as SessionFiles)
    await vi.waitFor(() => expect(f.files.close).toHaveBeenCalledOnce())
    expect(f.files.openDownload).not.toHaveBeenCalled()
  })
  it('rejects data if authorization changes during read, without exposing raw errors', async () => {
    const f = fixture()
    f.reader.read.mockImplementation(() => {
      vi.mocked(f.source.authorize).mockRejectedValue(new Error('private credential detail'))
      return Promise.resolve({ data: Buffer.from('hello'), eof: true })
    })
    const start = await f.manager.execute(1, { operation: 'start', path: '/file' })
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 })).rejects.toThrow('FILE_ACCESS_DENIED')
    expect(vi.mocked(f.source.audit).mock.calls.some(([event]) => event.success === true)).toBe(false)
    expect(JSON.stringify(vi.mocked(f.source.audit).mock.calls)).not.toContain('private credential')
  })
  it('checks authorization again after final audit before delivering hash', async () => {
    const f = fixture()
    vi.mocked(f.source.audit).mockImplementation(event => {
      if (event.success) vi.mocked(f.source.authorize).mockRejectedValue(new Error('revoked'))
      return Promise.resolve()
    })
    const start = await f.manager.execute(1, { operation: 'start', path: '/file' })
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 })).rejects.toThrow('FILE_ACCESS_DENIED')
  })
  it('a stale unregister cannot close a replacement FileSession', async () => {
    const f = fixture()
    const start = await f.manager.execute(1, { operation: 'start', path: '/file' })
    const replacement = fixture(Buffer.from('new'), f.manager)
    f.manager.unregister(1, f.source)
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset: 0 })).rejects.toThrow('FILE_DOWNLOAD_UNAVAILABLE')
    await expect(f.manager.execute(1, { operation: 'start', path: '/new' })).resolves.toHaveProperty('downloadId')
    expect(replacement.files.close).not.toHaveBeenCalled()
    f.manager.unregister(1)
  })
  it('expires stalled and absolute-duration transfers and releases capacity', async () => {
    vi.useFakeTimers()
    const f = fixture(Buffer.alloc(32 * 1024 * 1024))
    await f.manager.execute(1, { operation: 'start', path: '/file' })
    await vi.advanceTimersByTimeAsync(30_001)
    expect(f.files.close).toHaveBeenCalledOnce()
    const start = await f.manager.execute(1, { operation: 'start', path: '/file' })
    let offset = 0
    for (let index = 0; index < 29; index++) {
      await vi.advanceTimersByTimeAsync(20_000)
      offset = (await f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset })).offset!
    }
    await vi.advanceTimersByTimeAsync(20_000)
    await expect(f.manager.execute(1, { operation: 'next', downloadId: start.downloadId, offset })).rejects.toThrow('FILE_DOWNLOAD_UNAVAILABLE')
    expect(f.files.close).toHaveBeenCalledTimes(2)
  })
  it.each([null, {}, { operation: 'other' }, { operation: 'start', path: 'relative' },
    { operation: 'next', downloadId: 'wrong', offset: 0 }, { operation: 'cancel', downloadId: 'wrong' }])('fails closed for malformed input %j', async input => {
    const f = fixture()
    await expect(f.manager.execute(1, input as never)).rejects.toThrow(/^FILE_/)
    expect(f.source.files).not.toHaveBeenCalled()
  })
  it('does not open a remote channel when started audit fails', async () => {
    const f = fixture(); vi.mocked(f.source.audit).mockRejectedValue(new Error('database secret'))
    await expect(f.manager.execute(1, { operation: 'start', path: '/file' })).rejects.toThrow('FILE_OPERATION_FAILED')
    expect(f.source.files).not.toHaveBeenCalled()
  })
})
