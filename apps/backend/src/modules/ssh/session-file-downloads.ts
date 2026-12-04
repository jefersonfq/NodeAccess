import { createHash, randomUUID, type Hash } from 'node:crypto'
import { SFTP_TRANSFER_MAX_BYTES } from '@nodeaccess/shared'
import { filePath, SESSION_DOWNLOAD_CHUNK_BYTES, type SessionFileDownloadReader, type SessionFiles } from './session-files.js'
import type { FileSession } from './session-file-utilities.js'

export interface FileDownloadInput {
  operation: 'start' | 'next' | 'cancel'
  path?: string
  downloadId?: string
  offset?: number
}
export interface FileDownloadResult {
  downloadId?: string; size?: number; offset?: number; data?: string
  eof?: boolean; hash?: string; cancelled?: boolean
}
interface ActiveDownload {
  source: FileSession; id: string; path: string; controller: AbortController
  files?: SessionFiles; reader?: SessionFileDownloadReader
  offset: number; hash: Hash; busy: boolean; terminal: boolean; audited: boolean
  idle: ReturnType<typeof setTimeout>; deadline: ReturnType<typeof setTimeout>
}
const DOWNLOAD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SAFE_ERRORS = new Set(['FILE_TOO_LARGE', 'FILE_SESSION_UNAVAILABLE', 'FILE_DOWNLOAD_UNAVAILABLE',
  'FILE_ACCESS_DENIED', 'FILE_CANCELLED', 'FILE_CONFLICT', 'FILE_BUSY', 'FILE_DOWNLOAD_INVALID',
  'FILE_DOWNLOAD_INTEGRITY', 'FILE_PATH_INVALID', 'FILE_REGULAR_REQUIRED'])
function safeError(error: unknown): string {
  if (error instanceof Error && SAFE_ERRORS.has(error.message)) return error.message
  return (error as { code?: number } | null)?.code === 3 ? 'FILE_ACCESS_DENIED' : 'FILE_OPERATION_FAILED'
}
function validate(input: FileDownloadInput): void {
  if (!input || typeof input !== 'object' || !['start', 'next', 'cancel'].includes(input.operation)) throw new Error('FILE_DOWNLOAD_INVALID')
  const allowed = input.operation === 'start' ? ['operation', 'path'] : input.operation === 'next'
    ? ['operation', 'downloadId', 'offset'] : ['operation', 'downloadId']
  if (Object.keys(input).some(key => !allowed.includes(key))) throw new Error('FILE_DOWNLOAD_INVALID')
  if (input.operation === 'start') { filePath(input.path); return }
  if (typeof input.downloadId !== 'string' || !DOWNLOAD_ID.test(input.downloadId)) throw new Error('FILE_DOWNLOAD_INVALID')
  if (input.operation === 'next' && (!Number.isSafeInteger(input.offset) || input.offset! < 0)) throw new Error('FILE_DOWNLOAD_INVALID')
}

/** Downloads belong to the exact authenticated FileSession, never to a host lookup. */
export class SessionFileDownloads {
  private readonly sessions = new Map<number, FileSession>()
  private readonly active = new Map<number, ActiveDownload>()

  register(source: FileSession): void {
    if (this.sessions.get(source.sessionId) !== source) this.unregister(source.sessionId)
    this.sessions.set(source.sessionId, source)
  }
  unregister(sessionId: number, expected?: FileSession): void {
    if (expected && this.sessions.get(sessionId) !== expected) return
    this.sessions.delete(sessionId)
    const operation = this.active.get(sessionId)
    if (operation) this.fail(operation, 'FILE_SESSION_UNAVAILABLE')
  }
  async execute(sessionId: number, input: FileDownloadInput): Promise<FileDownloadResult> {
    validate(input)
    const source = this.sessions.get(sessionId)
    if (!source) throw new Error('FILE_SESSION_UNAVAILABLE')
    if (input.operation === 'start') return this.start(source, filePath(input.path))
    const operation = this.active.get(sessionId)
    if (!operation || operation.source !== source || operation.id !== input.downloadId) throw new Error('FILE_DOWNLOAD_UNAVAILABLE')
    if (input.operation === 'cancel') {
      this.fail(operation, 'FILE_CANCELLED')
      return { cancelled: true }
    }
    if (operation.busy) throw new Error('FILE_BUSY')
    if (input.offset !== operation.offset) throw new Error('FILE_DOWNLOAD_INVALID')
    operation.busy = true
    this.touch(operation)
    try {
      await this.authorize(operation)
      const result = await this.abortable(operation, operation.reader!.read(operation.offset, SESSION_DOWNLOAD_CHUNK_BYTES))
      await this.authorize(operation)
      operation.hash.update(result.data)
      operation.offset += result.data.length
      const response: FileDownloadResult = {
        downloadId: operation.id, size: operation.reader!.size, offset: operation.offset,
        data: result.data.toString('base64'), eof: result.eof,
      }
      if (result.eof) {
        if (operation.offset !== operation.reader!.size) throw new Error('FILE_DOWNLOAD_INTEGRITY')
        response.hash = operation.hash.digest('hex')
        await this.authorize(operation)
        await this.abortable(operation, operation.source.audit({ operation: 'download', operationId: operation.id, path: operation.path,
          size: operation.offset, success: true, state: 'completed', hash: response.hash,
          completionVerified: true, deliveryVerified: false, transport: 'session-sftp' }))
        await this.authorize(operation)
        this.release(operation)
      } else this.touch(operation)
      return response
    } catch (error) {
      const code = operation.controller.signal.aborted ? 'FILE_CANCELLED' : safeError(error)
      this.fail(operation, code)
      throw new Error(code)
    } finally { operation.busy = false }
  }
  private async start(source: FileSession, path: string): Promise<FileDownloadResult> {
    if (this.active.has(source.sessionId) || this.active.size >= 8) throw new Error('FILE_BUSY')
    const operation: ActiveDownload = {
      source, id: randomUUID(), path, controller: new AbortController(),
      offset: 0, hash: createHash('sha256'), busy: true, terminal: false, audited: false,
      idle: undefined!, deadline: undefined!,
    }
    // Claim synchronously before authorization/audit/channel acquisition can yield.
    this.active.set(source.sessionId, operation)
    this.touch(operation)
    operation.deadline = setTimeout(() => this.fail(operation, 'FILE_CANCELLED'), 600_000)
    operation.deadline.unref()
    try {
      await this.authorize(operation)
      operation.audited = true
      await this.abortable(operation, source.audit({ operation: 'download', operationId: operation.id, path, state: 'started',
        success: false, transport: 'session-sftp' }))
      await this.authorize(operation)
      const files = await this.abortable(operation, source.files().then(files => {
        if (operation.terminal) files.close()
        else operation.files = files
        return files
      }))
      await this.authorize(operation)
      operation.reader = await this.abortable(operation, files.openDownload(path, {
        maxBytes: SFTP_TRANSFER_MAX_BYTES, signal: operation.controller.signal,
        authorize: () => this.authorize(operation),
      }))
      await this.authorize(operation)
      this.touch(operation)
      return { downloadId: operation.id, size: operation.reader.size, offset: 0 }
    } catch (error) {
      const code = operation.controller.signal.aborted ? 'FILE_CANCELLED' : safeError(error)
      this.fail(operation, code)
      throw new Error(code)
    } finally { operation.busy = false }
  }
  private async authorize(operation: ActiveDownload): Promise<void> {
    this.assertCurrent(operation)
    try { await this.abortable(operation, operation.source.authorize()) }
    catch (error) {
      if (operation.controller.signal.aborted) throw new Error('FILE_CANCELLED')
      throw new Error(safeError(error) === 'FILE_SESSION_UNAVAILABLE' ? 'FILE_SESSION_UNAVAILABLE' : 'FILE_ACCESS_DENIED')
    }
    this.assertCurrent(operation)
  }
  private assertCurrent(operation: ActiveDownload): void {
    if (operation.controller.signal.aborted || operation.terminal) throw new Error('FILE_CANCELLED')
    if (this.sessions.get(operation.source.sessionId) !== operation.source
      || this.active.get(operation.source.sessionId) !== operation) throw new Error('FILE_SESSION_UNAVAILABLE')
  }
  private abortable<T>(operation: ActiveDownload, promise: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const signal = operation.controller.signal
      const abort = (): void => { reject(new Error('FILE_CANCELLED')) }
      signal.addEventListener('abort', abort, { once: true })
      if (signal.aborted) { signal.removeEventListener('abort', abort); void promise.catch(() => {}); abort(); return }
      promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort)).catch(() => {})
    })
  }
  private touch(operation: ActiveDownload): void {
    clearTimeout(operation.idle)
    operation.idle = setTimeout(() => this.fail(operation, 'FILE_CANCELLED'), 30_000)
    operation.idle.unref()
  }
  private release(operation: ActiveDownload): void {
    if (operation.terminal) return
    operation.terminal = true
    clearTimeout(operation.idle); clearTimeout(operation.deadline)
    operation.controller.abort()
    void operation.reader?.close()
    operation.files?.close()
    if (this.active.get(operation.source.sessionId) === operation) this.active.delete(operation.source.sessionId)
  }
  private fail(operation: ActiveDownload, code: string): void {
    if (operation.terminal) return
    this.release(operation)
    if (operation.audited) void operation.source.audit({ operation: 'download', operationId: operation.id,
      path: operation.path, size: operation.offset, state: 'failed', success: false,
      errorMessage: code, transport: 'session-sftp' }).catch(() => {})
  }
}
