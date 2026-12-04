import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadViaTerminalSftp } from './terminal-sftp-download.service'
import { handleTerminalSftpResult, registerTerminalSftpChannel } from './terminal-sftp-channel.service'

const stops: Array<() => void> = []
afterEach(() => { stops.splice(0).forEach(stop => stop()); vi.useRealTimers() })
const id = 'a71d0ef3-0801-4bf1-8ead-7e11bcc094a3'
type Input = { requestId: string; operation: string; offset?: number; downloadId?: string }
function fixture(bytes: Buffer, transform?: (reply: Record<string, unknown>, input: Input) => void): Input[] {
  const calls: Input[] = []
  stops.push(registerTerminalSftpChannel(42, raw => {
    const input = JSON.parse(raw) as Input
    calls.push(input)
    let reply: Record<string, unknown>
    if (input.operation === 'start') reply = { downloadId: id, size: bytes.length, offset: 0 }
    else if (input.operation === 'cancel') reply = { cancelled: true }
    else {
      const offset = input.offset ?? 0
      const part = bytes.subarray(offset, offset + 65536)
      const next = offset + part.length
      reply = { downloadId: id, size: bytes.length, offset: next, data: part.toString('base64'), eof: next === bytes.length,
        ...(next === bytes.length ? { hash: createHash('sha256').update(bytes).digest('hex') } : {}) }
    }
    transform?.(reply, input)
    handleTerminalSftpResult(42, { type: 'sftp_result', requestId: input.requestId, ok: true, ...reply })
  }, { download: true }))
  return calls
}
describe('download on the authenticated terminal route', () => {
  it.each([0, 1, 65536, 65537, 150001])('preserves every byte and validates hash for %i bytes', async length => {
    const bytes = Buffer.from(Array.from({ length }, (_, i) => i % 256))
    const calls = fixture(bytes)
    const blob = await downloadViaTerminalSftp(42, '/pasta/ação.bin')
    expect(Buffer.from(await blob.arrayBuffer())).toEqual(bytes)
    expect(calls.filter(call => call.operation === 'next')).toHaveLength(Math.max(1, Math.ceil(length / 65536)))
    expect(calls.some(call => call.operation === 'cancel')).toBe(false)
  })
  it('rejects a corrupted final digest and releases only its own download', async () => {
    const calls = fixture(Buffer.from('bytes'), (reply, input) => { if (input.operation === 'next') reply.hash = '0'.repeat(64) })
    await expect(downloadViaTerminalSftp(42, '/x')).rejects.toThrow('FILE_DOWNLOAD_INTEGRITY')
    expect(calls.at(-1)).toMatchObject({ operation: 'cancel', downloadId: id })
  })
  it.each(['offset', 'size', 'downloadId', 'eof', 'data'])('rejects invalid %s without producing a file', async field => {
    const calls = fixture(Buffer.from('bytes'), (reply, input) => { if (input.operation === 'next') reply[field] = field === 'data' ? '!not-base64!' : null })
    await expect(downloadViaTerminalSftp(42, '/x')).rejects.toThrow('FILE_DOWNLOAD_INVALID')
    expect(calls.at(-1)?.operation).toBe('cancel')
  })
  it('rejects oversized advertised files before reading and cancels the owned handle', async () => {
    const calls = fixture(Buffer.from('x'), (reply, input) => { if (input.operation === 'start') reply.size = 32 * 1024 * 1024 + 1 })
    await expect(downloadViaTerminalSftp(42, '/x')).rejects.toThrow('FILE_DOWNLOAD_INVALID')
    expect(calls.map(call => call.operation)).toEqual(['start', 'cancel'])
  })
  it('stops reading after context changes and never returns a completed Blob', async () => {
    let active = true
    const calls = fixture(Buffer.alloc(65537))
    await expect(downloadViaTerminalSftp(42, '/x', { active: () => active, progress: () => { active = false } })).rejects.toThrow('aborted')
    expect(calls.map(call => call.operation)).toEqual(['start', 'next', 'cancel'])
  })
  it('does not send requests on a replacement transport with the same session id', async () => {
    const replacement = vi.fn()
    fixture(Buffer.alloc(65537))
    await expect(downloadViaTerminalSftp(42, '/x', { progress: () => { stops.push(registerTerminalSftpChannel(42, replacement, { download: true })) } })).rejects.toThrow('SFTP_SESSION_UNAVAILABLE')
    expect(replacement).not.toHaveBeenCalled()
  })
  it('refuses an older gateway capability without attempting an alternate route', async () => {
    const send = vi.fn()
    stops.push(registerTerminalSftpChannel(42, send))
    await expect(downloadViaTerminalSftp(42, '/x')).rejects.toThrow('FILE_DOWNLOAD_UNAVAILABLE')
    expect(send).not.toHaveBeenCalled()
  })
  it('aborts a pending chunk immediately and sends cancellation without the aborted signal', async () => {
    const controller = new AbortController()
    const calls: Input[] = []
    stops.push(registerTerminalSftpChannel(42, raw => {
      const input = JSON.parse(raw) as Input; calls.push(input)
      if (input.operation === 'start') handleTerminalSftpResult(42, { type: 'sftp_result', requestId: input.requestId, ok: true, downloadId: id, offset: 0, size: 10 })
      else if (input.operation === 'next') controller.abort()
      else handleTerminalSftpResult(42, { type: 'sftp_result', requestId: input.requestId, ok: true })
    }, { download: true }))
    await expect(downloadViaTerminalSftp(42, '/x', { signal: controller.signal })).rejects.toThrow('aborted')
    expect(calls.map(call => call.operation)).toEqual(['start', 'next', 'cancel'])
  })
})
