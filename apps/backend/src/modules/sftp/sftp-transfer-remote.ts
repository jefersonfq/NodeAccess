import { createHash } from 'node:crypto'
import { posix } from 'node:path'
import type { Readable } from 'node:stream'
import type { FileEntry, Stats } from 'ssh2'
import type { SftpTransferChannel } from './sftp.service.js'
import { transferError } from './sftp-transfer-state.js'
import { AppError } from '../../shared/errors.js'
import type { ConfirmedChunk } from './sftp-transfer.repository.js'

const BLOCK = 64 * 1024
type Callback<T> = (error: Error | undefined | null, result: T) => void

export class SftpTransferRemote {
  private handles = 0
  private uncertain = false
  constructor(readonly channel: SftpTransferChannel, private readonly beforeMutation: () => Promise<void> = () => channel.authorize()) {}
  get quiescent(): boolean { return this.handles === 0 && !this.uncertain }

  private call<T>(run: (callback: Callback<T>) => void): Promise<T> {
    return new Promise((resolve, reject) => {
      let settled = false
      const finish = (error: Error | undefined | null, result?: T): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        this.channel.signal.removeEventListener('abort', aborted)
        if (error) {
          if (!(error instanceof AppError && error.code === 'SFTP_CAPABILITY_UNSUPPORTED') && (!('code' in error) || typeof error.code !== 'number')) this.uncertain = true
          reject(error)
        } else resolve(result as T)
      }
      const aborted = (): void => finish(transferError('SFTP_RESULT_UNKNOWN'))
      const timer = setTimeout(() => { this.uncertain = true; this.channel.abort(); finish(transferError('SFTP_RESULT_UNKNOWN')) }, 30_000)
      timer.unref()
      this.channel.signal.addEventListener('abort', aborted, { once: true })
      if (this.channel.signal.aborted) { aborted(); return }
      try { run((error, value) => finish(error, value)) }
      catch (error) { finish(error instanceof Error ? error : new Error('SFTP_REMOTE_ERROR')) }
    })
  }

  lstat(path: string): Promise<Stats> { return this.call(callback => this.channel.sftp.lstat(path, callback)) }
  async exists(path: string): Promise<boolean> {
    try { await this.lstat(path); return true }
    catch (error) { if (error instanceof Error && 'code' in error && error.code === 2) return false; throw error }
  }
  private realpath(path: string): Promise<string> { return this.call(callback => this.channel.sftp.realpath(path, callback)) }
  async mkdir(path: string): Promise<void> { await this.beforeMutation(); return this.call(callback => this.channel.sftp.mkdir(path, { mode: 0o700 }, error => callback(error, undefined))) }
  async unlink(path: string): Promise<void> { await this.beforeMutation(); return this.call(callback => this.channel.sftp.unlink(path, error => callback(error, undefined))) }
  async rmdir(path: string): Promise<void> { await this.beforeMutation(); return this.call(callback => this.channel.sftp.rmdir(path, error => callback(error, undefined))) }
  async hardlink(source: string, destination: string): Promise<void> {
    await this.beforeMutation()
    return this.call(callback => {
      try { this.channel.sftp.ext_openssh_hardlink(source, destination, error => callback(error, undefined)) }
      catch (error) {
        // This synchronous rejection is the installed public ssh2 API's capability check, before any request.
        if (error instanceof Error && error.message === 'Server does not support this extended request') callback(transferError('SFTP_CAPABILITY_UNSUPPORTED', 422), undefined)
        else throw error
      }
    })
  }

  async trustedDirectory(directory: string): Promise<number> {
    await this.channel.authorize()
    if (await this.realpath(directory) !== directory) throw transferError('SFTP_CAPABILITY_UNSUPPORTED', 422)
    const home = await this.realpath('.')
    const account = await this.lstat(home)
    const uid = account.uid
    let path = directory
    for (;;) {
      const attrs = await this.lstat(path)
      if (!attrs.isDirectory() || attrs.isSymbolicLink() || (attrs.mode & 0o022) !== 0 || (attrs.uid !== 0 && attrs.uid !== uid)) {
        throw transferError('SFTP_CAPABILITY_UNSUPPORTED', 422)
      }
      if (path === '/') break
      path = posix.dirname(path)
    }
    return uid
  }

  private async open(path: string, flags: 'r' | 'r+' | 'wx'): Promise<Buffer> {
    if (flags !== 'r') await this.beforeMutation()
    this.handles += 1
    try { return await this.call(callback => this.channel.sftp.open(path, flags, { mode: 0o600 }, callback)) }
    catch (error) { if (!this.uncertain) this.handles -= 1; throw error }
  }
  private async close(handle: Buffer): Promise<void> {
    await this.call<void>(callback => this.channel.sftp.close(handle, error => callback(error, undefined)))
    this.handles -= 1
  }
  private async write(handle: Buffer, buffer: Buffer, offset: number): Promise<void> {
    await this.beforeMutation()
    await this.call<void>(callback => this.channel.sftp.write(handle, buffer, 0, buffer.length, offset, error => callback(error, undefined)))
  }

  async writeMarker(path: string, marker: string): Promise<void> {
    const handle = await this.open(path, 'wx')
    try { await this.write(handle, Buffer.from(marker), 0) }
    finally { await this.close(handle) }
  }

  async writePayload(path: string, input: Readable, size: number): Promise<string> {
    const handle = await this.open(path, 'wx')
    let received = 0
    const hash = createHash('sha256')
    const stalled = (): void => { input.destroy(transferError('SFTP_CONTENT_MISMATCH')) }
    let idle = setTimeout(stalled, 30_000)
    const aborted = (): void => { input.destroy(transferError('SFTP_RESULT_UNKNOWN')) }
    this.channel.signal.addEventListener('abort', aborted, { once: true })
    if (this.channel.signal.aborted) aborted()
    try {
      for await (const value of input) {
        clearTimeout(idle); idle = setTimeout(stalled, 30_000)
        const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value as string)
        if (received + bytes.length > size) throw transferError('SFTP_CONTENT_MISMATCH')
        for (let offset = 0; offset < bytes.length; offset += BLOCK) {
          const block = bytes.subarray(offset, offset + BLOCK)
          await this.write(handle, block, received)
          hash.update(block); received += block.length
        }
      }
      if (received !== size) throw transferError('SFTP_CONTENT_MISMATCH')
      return hash.digest('hex')
    } finally {
      clearTimeout(idle)
      this.channel.signal.removeEventListener('abort', aborted)
      input.destroy()
      await this.close(handle)
    }
  }

  async hashFile(path: string, size: number): Promise<string> {
    const attrs = await this.lstat(path)
    if (!attrs.isFile() || attrs.isSymbolicLink() || attrs.size !== size) throw transferError('SFTP_CONTENT_MISMATCH')
    const handle = await this.open(path, 'r'), buffer = Buffer.alloc(BLOCK), hash = createHash('sha256')
    let offset = 0
    try {
      for (;;) {
        await this.beforeMutation()
        const read = await this.call<number>(callback => this.channel.sftp.read(handle, buffer, 0, BLOCK, offset, (error, count) => callback(error, count)))
        if (!read) break
        if (offset + read > size) throw transferError('SFTP_CONTENT_MISMATCH')
        hash.update(buffer.subarray(0, read)); offset += read
      }
      if (offset !== size) throw transferError('SFTP_CONTENT_MISMATCH')
      return hash.digest('hex')
    } finally { await this.close(handle) }
  }

  async writeChunk(path: string, bytes: Buffer, offset: number): Promise<void> {
    const attrs = await this.lstat(path)
    if (!attrs.isFile() || attrs.isSymbolicLink() || attrs.size !== offset) throw transferError('SFTP_CONTENT_MISMATCH')
    const handle = await this.open(path, 'r+')
    try {
      for (let start = 0; start < bytes.length; start += BLOCK) await this.write(handle, bytes.subarray(start, start + BLOCK), offset + start)
    } finally { await this.close(handle) }
  }

  async verifyChunks(path: string, chunks: ConfirmedChunk[], size: number): Promise<string> {
    const attrs = await this.lstat(path)
    if (!attrs.isFile() || attrs.isSymbolicLink() || attrs.size !== size) throw transferError('SFTP_CONTENT_MISMATCH')
    const handle = await this.open(path, 'r'), buffer = Buffer.alloc(BLOCK), full = createHash('sha256')
    let offset = 0
    try {
      for (const [index, chunk] of chunks.entries()) {
        if (chunk.index !== index || chunk.offset !== offset || chunk.size <= 0 || chunk.size > 1024 * 1024) throw transferError('SFTP_CONTENT_MISMATCH')
        const hash = createHash('sha256'), end = offset + chunk.size
        while (offset < end) {
          await this.beforeMutation()
          const count = Math.min(BLOCK, end - offset)
          const read = await this.call<number>(callback => this.channel.sftp.read(handle, buffer, 0, count, offset, (error, bytes) => callback(error, bytes)))
          if (!read || read > count) throw transferError('SFTP_CONTENT_MISMATCH')
          hash.update(buffer.subarray(0, read)); full.update(buffer.subarray(0, read)); offset += read
        }
        if (hash.digest('hex') !== chunk.hash) throw transferError('SFTP_CONTENT_MISMATCH')
      }
      if (offset !== size) throw transferError('SFTP_CONTENT_MISMATCH')
      return full.digest('hex')
    } finally { await this.close(handle) }
  }

  async verifyPrivateDirectory(directory: string, markerHash: string, uid: number): Promise<void> {
    const attrs = await this.lstat(directory)
    if (!attrs.isDirectory() || attrs.isSymbolicLink() || attrs.uid !== uid || (attrs.mode & 0o777) !== 0o700) throw transferError('SFTP_RESULT_UNKNOWN')
    const entries = await this.call<FileEntry[]>(callback => this.channel.sftp.readdir(directory, callback))
    if (entries.some(entry => !['.', '..', 'owner', 'content', 'probe'].includes(entry.filename))) throw transferError('SFTP_RESULT_UNKNOWN')
    const marker = posix.join(directory, 'owner'), markerAttrs = await this.lstat(marker)
    if (!markerAttrs.isFile() || markerAttrs.isSymbolicLink() || markerAttrs.uid !== uid || markerAttrs.size !== 64 || (markerAttrs.mode & 0o077) !== 0) throw transferError('SFTP_RESULT_UNKNOWN')
    if (await this.hashFile(marker, 64) !== markerHash) throw transferError('SFTP_RESULT_UNKNOWN')
    for (const name of ['content', 'probe']) {
      const payload = posix.join(directory, name)
      if (await this.exists(payload)) {
        const content = await this.lstat(payload)
        if (!content.isFile() || content.isSymbolicLink() || content.uid !== uid || (content.mode & 0o077) !== 0) throw transferError('SFTP_RESULT_UNKNOWN')
      }
    }
  }

  async probePublication(directory: string, markerHash: string): Promise<void> {
    const probe = posix.join(directory, 'probe')
    await this.hardlink(posix.join(directory, 'owner'), probe)
    let rejected = false
    try { await this.hardlink(posix.join(directory, 'content'), probe) }
    catch (error) {
      if (!this.quiescent || !(error instanceof Error) || !('code' in error) || ![4, 11].includes(Number(error.code))) throw error
      rejected = true
    }
    if (!rejected || await this.hashFile(probe, 64) !== markerHash) throw transferError('SFTP_CAPABILITY_UNSUPPORTED', 422)
    await this.unlink(probe)
  }
}
