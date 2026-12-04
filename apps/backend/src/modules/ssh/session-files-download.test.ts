import { describe, expect, it, vi } from 'vitest'
import type { SFTPWrapper, Stats } from 'ssh2'
import { SessionFiles, SESSION_FILE_LIMIT } from './session-files.js'

function fixture(data = Buffer.from('hello')) {
  const controller = new AbortController()
  let attributes = { size: data.length, mtime: 1, mode: 0o100600, uid: 1000, gid: 1000,
    isFile: () => true, isSymbolicLink: () => false } as Stats
  const sftp = {
    lstat: vi.fn((_: string, cb: (error: null, attrs: Stats) => void) => cb(null, { ...attributes })),
    fstat: vi.fn((_: Buffer, cb: (error: null, attrs: Stats) => void) => cb(null, { ...attributes })),
    open: vi.fn((_: string, _flags: string, cb: (error: null, handle: Buffer) => void) => cb(null, Buffer.from('handle'))),
    read: vi.fn((_handle: Buffer, buffer: Buffer, start: number, length: number, offset: number, cb: (error: null, count: number) => void) => {
      const count = data.copy(buffer, start, offset, offset + length)
      cb(null, count)
    }),
    close: vi.fn((_: Buffer, cb: () => void) => cb()), end: vi.fn(),
  }
  const authorize = vi.fn().mockResolvedValue(undefined)
  const files = new SessionFiles(sftp as unknown as SFTPWrapper)
  const open = (maxBytes = 32 * 1024 * 1024) => files.openDownload('/tmp/file', { maxBytes, signal: controller.signal, authorize })
  return { files, sftp, authorize, controller, open, setAttrs: (update: Partial<Stats>) => { attributes = { ...attributes, ...update } } }
}
describe('session file incremental download reader', () => {
  it('reads only requested chunks and retains the legacy editor limit', async () => {
    const f = fixture(Buffer.alloc(70_000, 42)); const reader = await f.open()
    expect(await reader.read(0, 65_536)).toMatchObject({ eof: false, data: Buffer.alloc(65_536, 42) })
    expect(await reader.read(65_536, 65_536)).toMatchObject({ eof: true, data: Buffer.alloc(4464, 42) })
    expect(f.sftp.read.mock.calls.map(call => call[3])).toEqual([65_536, 4464])
    expect(SESSION_FILE_LIMIT).toBe(2 * 1024 * 1024)
    await reader.close(); await reader.close()
    expect(f.sftp.close).toHaveBeenCalledOnce(); expect(f.sftp.end).not.toHaveBeenCalled()
  })
  it('probes EOF for an empty file', async () => {
    const f = fixture(Buffer.alloc(0)); const reader = await f.open()
    expect(await reader.read(0, 65_536)).toEqual({ data: Buffer.alloc(0), eof: true })
    expect(f.sftp.read.mock.calls[0][3]).toBe(1)
    await reader.close()
  })
  it('accepts the exact cap and rejects cap+1 before opening', async () => {
    const f = fixture(); f.setAttrs({ size: 32 * 1024 * 1024 })
    const reader = await f.open(); await reader.close()
    f.setAttrs({ size: 32 * 1024 * 1024 + 1 })
    await expect(f.open()).rejects.toThrow('FILE_TOO_LARGE')
    expect(f.sftp.open).toHaveBeenCalledOnce()
  })
  it.each([{ isFile: () => false }, { isSymbolicLink: () => true }])('rejects directories and symlinks before opening', async attrs => {
    const f = fixture(); f.setAttrs(attrs)
    await expect(f.open()).rejects.toThrow('FILE_REGULAR_REQUIRED')
    expect(f.sftp.open).not.toHaveBeenCalled()
  })
  it('rejects a changed handle snapshot and closes its handle', async () => {
    const f = fixture(); f.sftp.open.mockImplementation((_path, _flags, cb) => { f.setAttrs({ mtime: 2 }); cb(null, Buffer.from('handle')) })
    await expect(f.open()).rejects.toThrow('FILE_CONFLICT')
    expect(f.sftp.close).toHaveBeenCalledOnce()
  })
  it('detects growth/mutation during a read before returning bytes', async () => {
    const f = fixture(); const reader = await f.open()
    f.sftp.read.mockImplementation((_handle, buffer, _start, _length, _offset, cb) => {
      buffer.write('hello'); f.setAttrs({ size: 6 }); cb(null, 5)
    })
    await expect(reader.read(0, 65_536)).rejects.toThrow('FILE_CONFLICT')
    await reader.close()
  })
  it('rejects premature EOF and invalid offsets without returning data', async () => {
    const f = fixture(); const reader = await f.open()
    await expect(reader.read(-1, 65_536)).rejects.toThrow('FILE_DOWNLOAD_INVALID')
    await expect(reader.read(0, 65_537)).rejects.toThrow('FILE_DOWNLOAD_INVALID')
    expect(f.sftp.read).not.toHaveBeenCalled()
    f.sftp.read.mockImplementation((_h, _b, _s, _l, _o, cb) => cb(null, 0))
    await expect(reader.read(0, 65_536)).rejects.toThrow('FILE_CONFLICT')
    await reader.close()
  })
  it('closes a handle acquired after cancellation during open', async () => {
    const f = fixture(); let opened!: (error: null, handle: Buffer) => void
    f.sftp.open.mockImplementation((_p, _f, cb) => { opened = cb })
    const pending = f.open()
    await vi.waitFor(() => expect(f.sftp.open).toHaveBeenCalled())
    f.controller.abort()
    await expect(pending).rejects.toThrow('FILE_CANCELLED')
    opened(null, Buffer.from('late'))
    expect(f.sftp.close).toHaveBeenCalledWith(Buffer.from('late'), expect.any(Function))
  })
  it('ignores a late handle close error after the dedicated channel is gone', async () => {
    const f = fixture(); let opened!: (error: null, handle: Buffer) => void
    f.sftp.open.mockImplementation((_p, _f, cb) => { opened = cb })
    f.sftp.close.mockImplementation(() => { throw new Error('channel gone') })
    const pending = f.open()
    await vi.waitFor(() => expect(f.sftp.open).toHaveBeenCalled())
    f.controller.abort()
    await expect(pending).rejects.toThrow('FILE_CANCELLED')
    expect(() => opened(null, Buffer.from('late'))).not.toThrow()
  })
  it('cancels a hanging read promptly and suppresses later data', async () => {
    const f = fixture(); const reader = await f.open()
    f.sftp.read.mockImplementation(() => {})
    const pending = reader.read(0, 65_536)
    await vi.waitFor(() => expect(f.sftp.read).toHaveBeenCalled())
    f.controller.abort()
    await expect(pending).rejects.toThrow('FILE_CANCELLED')
    expect(f.sftp.close).toHaveBeenCalledOnce()
  })
  it('rechecks authorization after the remote read', async () => {
    const f = fixture(); const reader = await f.open()
    f.sftp.read.mockImplementation((_h, _b, _s, _l, _o, cb) => {
      f.authorize.mockRejectedValue(new Error('FILE_ACCESS_DENIED')); cb(null, 5)
    })
    await expect(reader.read(0, 65_536)).rejects.toThrow('FILE_ACCESS_DENIED')
    await reader.close()
  })
  it('refuses a download on a closed dedicated channel', async () => {
    const f = fixture(); f.files.close()
    await expect(f.open()).rejects.toThrow('FILE_SESSION_UNAVAILABLE')
    expect(f.sftp.open).not.toHaveBeenCalled()
  })
})
