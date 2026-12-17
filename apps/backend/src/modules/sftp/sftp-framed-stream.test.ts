import { afterEach, describe, expect, it, vi } from 'vitest'
import { SftpFramedStream, SFTP_FRAME_BYTES, type SftpFrame } from './sftp-framed-stream.js'

afterEach(() => vi.useRealTimers())

describe('bounded SFTP transport', () => {
  it('splits a write and completes only after each acknowledged frame', async () => {
    const frames: SftpFrame[] = []
    const socket = new SftpFramedStream(frame => { frames.push(frame); return Promise.resolve() })
    const done = vi.fn()
    socket.write(Buffer.alloc(SFTP_FRAME_BYTES + 7, 42), done)
    expect(frames).toHaveLength(1)
    expect(done).not.toHaveBeenCalled()
    socket.receive({ type: 'ack', sequence: 0 })
    expect(frames).toHaveLength(2)
    expect(frames[1]).toMatchObject({ type: 'data', sequence: 1, data: Buffer.alloc(7, 42).toString('base64') })
    expect(done).not.toHaveBeenCalled()
    socket.receive({ type: 'ack', sequence: 1 })
    await new Promise(resolve => setImmediate(resolve))
    expect(done).toHaveBeenCalledOnce()
    socket.destroy()
  })

  it('withholds ACK when a stalled reader reaches its high-water mark', () => {
    const send = vi.fn(async (_frame: SftpFrame) => {})
    const socket = new SftpFramedStream(send)
    socket.receive({ type: 'data', sequence: 0, data: Buffer.alloc(SFTP_FRAME_BYTES).toString('base64') })
    expect(socket.readableLength).toBe(SFTP_FRAME_BYTES)
    expect(send).not.toHaveBeenCalled()
    expect(socket.read()).toHaveLength(SFTP_FRAME_BYTES)
    expect(send).toHaveBeenCalledWith({ type: 'ack', sequence: 0 })
    socket.destroy()
  })

  it.each([
    { type: 'data', sequence: 1, data: 'eA==' },
    { type: 'data', sequence: 0, data: '?' },
    { type: 'data', sequence: 0, data: Buffer.alloc(SFTP_FRAME_BYTES + 1).toString('base64') },
    { type: 'ack', sequence: 0 },
  ] as SftpFrame[])('closes malformed or out-of-order input: $type/$sequence', frame => {
    const socket = new SftpFramedStream(async () => {})
    socket.receive(frame)
    expect(socket.destroyed).toBe(true)
  })

  it('does not replay data after an ACK timeout', async () => {
    vi.useFakeTimers()
    const send = vi.fn(async (_frame: SftpFrame) => {})
    const socket = new SftpFramedStream(send, 100)
    const done = vi.fn()
    socket.write(Buffer.from('payload'), done)
    await vi.advanceTimersByTimeAsync(101)
    expect(socket.destroyed).toBe(true)
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ message: 'SFTP_TRANSPORT_ACK_TIMEOUT' }))
    expect(send.mock.calls.filter(([frame]) => frame.type === 'data')).toHaveLength(1)
  })

  it('closes a remote abort without bouncing a close notification', () => {
    const send = vi.fn(async (_frame: SftpFrame) => {})
    const socket = new SftpFramedStream(send)
    socket.receive({ type: 'close' })
    expect(socket.destroyed).toBe(true)
    expect(send).not.toHaveBeenCalled()
  })
})
