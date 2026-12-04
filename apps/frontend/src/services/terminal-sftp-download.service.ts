import { SFTP_TRANSFER_MAX_BYTES } from '@nodeaccess/shared'
import { terminalDownloadChannel, type SftpResult } from './terminal-sftp-channel.service'

const CHUNK_BYTES = 64 * 1024
function validStart(result: SftpResult): result is SftpResult & { downloadId: string; size: number } {
  return typeof result.downloadId === 'string' && /^[a-f0-9-]{36}$/i.test(result.downloadId)
    && Number.isSafeInteger(result.size) && result.size! >= 0 && result.size! <= SFTP_TRANSFER_MAX_BYTES && result.offset === 0
}
function readChunk(result: SftpResult, id: string, size: number, offset: number): Uint8Array<ArrayBuffer> {
  if (result.downloadId !== id || result.size !== size || typeof result.data !== 'string' || result.data.length > Math.ceil(CHUNK_BYTES / 3) * 4
    || typeof result.eof !== 'boolean' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(result.data)) throw new Error('FILE_DOWNLOAD_INVALID')
  const raw = atob(result.data)
  if (raw.length > CHUNK_BYTES || result.offset !== offset + raw.length || offset + raw.length > size
    || result.eof !== (offset + raw.length === size) || (!result.eof && raw.length === 0)) throw new Error('FILE_DOWNLOAD_INVALID')
  return Uint8Array.from(raw, character => character.charCodeAt(0))
}

/** Pull one bounded block at a time on the already authenticated terminal route. */
export async function downloadViaTerminalSftp(sessionId: number, path: string, options: {
  signal?: AbortSignal
  active?: () => boolean
  progress?: (percent: number, loaded: number, total?: number) => void
} = {}): Promise<Blob> {
  const request = terminalDownloadChannel(sessionId)
  const assertActive = (): void => {
    if (options.signal?.aborted || options.active?.() === false) throw new DOMException('aborted', 'AbortError')
  }
  let downloadId: string | undefined
  let finished = false
  const chunks: Uint8Array<ArrayBuffer>[] = []
  try {
    assertActive()
    const start = await request({ type: 'sftp_download', operation: 'start', path }, options.signal)
    // Keep the server identifier for cleanup even if other response fields are invalid.
    if (typeof start.downloadId === 'string' && /^[a-f0-9-]{36}$/i.test(start.downloadId)) downloadId = start.downloadId
    if (!validStart(start)) throw new Error('FILE_DOWNLOAD_INVALID')
    let offset = 0
    for (;;) {
      assertActive()
      const result = await request({ type: 'sftp_download', operation: 'next', downloadId, offset }, options.signal)
      assertActive()
      const bytes = readChunk(result, start.downloadId, start.size, offset)
      chunks.push(bytes); offset += bytes.length
      options.progress?.(start.size ? Math.floor(offset / start.size * 100) : 100, offset, start.size)
      if (!result.eof) continue
      const blob = new Blob(chunks, { type: 'application/octet-stream' })
      const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
      assertActive()
      if (typeof result.hash !== 'string' || result.hash !== hash) throw new Error('FILE_DOWNLOAD_INTEGRITY')
      finished = true
      return blob
    }
  } finally {
    if (downloadId && !finished) {
      // A cancelled request must still release its own remote handle. No direct-network fallback.
      void request({ type: 'sftp_download', operation: 'cancel', downloadId }).catch(() => {})
    }
  }
}
