import { Duplex } from 'node:stream'

export const SFTP_FRAME_BYTES = 64 * 1024
type Done = (error?: Error | null) => void
export type SftpFrame = { type: 'data'; sequence: number; data: string } | { type: 'ack'; sequence: number } | { type: 'close' }

/** One unacknowledged frame per direction. Delivery loss closes, never replays, the TCP stream. */
export class SftpFramedStream extends Duplex {
  private outbound = 0
  private inbound = 0
  private pending: { sequence: number; done: Done; timer: ReturnType<typeof setTimeout> } | undefined
  private heldAck: number | undefined
  private remoteClosed = false

  constructor(private readonly send: (frame: SftpFrame) => Promise<void>, private readonly timeoutMs = 10_000) {
    super({ highWaterMark: SFTP_FRAME_BYTES })
    this.on('error', () => { /* Consumers observe error/close; unclaimed sockets must not crash the process. */ })
  }

  override _read(): void {
    if (this.heldAck === undefined) return
    const sequence = this.heldAck
    this.heldAck = undefined
    void this.send({ type: 'ack', sequence }).catch(() => this.destroy(new Error('SFTP_TRANSPORT_UNAVAILABLE')))
  }

  receive(frame: SftpFrame): void {
    if (this.destroyed) return
    if (frame.type === 'close') {
      this.remoteClosed = true
      this.destroy(new Error('SFTP_TRANSPORT_CLOSED'))
      return
    }
    if (frame.type === 'ack') {
      if (!this.pending || frame.sequence !== this.pending.sequence) return this.failProtocol()
      const pending = this.pending
      this.pending = undefined
      clearTimeout(pending.timer)
      pending.done()
      return
    }
    if (frame.sequence !== this.inbound || this.heldAck !== undefined
      || frame.data.length > Math.ceil(SFTP_FRAME_BYTES / 3) * 4
      || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(frame.data)) return this.failProtocol()
    const bytes = Buffer.from(frame.data, 'base64')
    if (!bytes.length || bytes.length > SFTP_FRAME_BYTES) return this.failProtocol()
    this.inbound += 1
    // Install before push: a flowing consumer can synchronously request another read.
    this.heldAck = frame.sequence
    if (this.push(bytes) && this.heldAck !== undefined) this._read()
  }

  private failProtocol(): void { this.destroy(new Error('SFTP_TRANSPORT_PROTOCOL')) }

  override _write(chunk: Buffer, _encoding: BufferEncoding, done: Done): void {
    let offset = 0
    const next: Done = (error) => {
      if (error || this.destroyed) { done(error ?? new Error('SFTP_TRANSPORT_CLOSED')); return }
      if (offset === chunk.length) { done(); return }
      const data = chunk.subarray(offset, offset + SFTP_FRAME_BYTES)
      offset += data.length
      const sequence = this.outbound++
      const timer = setTimeout(() => this.destroy(new Error('SFTP_TRANSPORT_ACK_TIMEOUT')), this.timeoutMs)
      timer.unref()
      this.pending = { sequence, timer, done: next }
      void this.send({ type: 'data', sequence, data: data.toString('base64') })
        .catch(() => this.destroy(new Error('SFTP_TRANSPORT_UNAVAILABLE')))
    }
    next()
  }

  override _final(done: Done): void {
    // SSH owns this dedicated transport. EOF is never a resumable half-open connection.
    this.destroy()
    done()
  }

  override _destroy(error: Error | null, done: Done): void {
    const pending = this.pending
    this.pending = undefined
    if (pending) { clearTimeout(pending.timer); pending.done(error ?? new Error('SFTP_TRANSPORT_CLOSED')) }
    if (!this.remoteClosed) void this.send({ type: 'close' }).catch(() => {})
    done(error)
  }
}
