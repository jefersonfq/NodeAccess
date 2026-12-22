import api from './api'
import type { ProgressCallback } from './sftp.service'
import type { UploadState } from './sftp-upload-queue'
import { SFTP_TRANSFER_MAX_BYTES } from '@nodeaccess/shared'

/** Bounded legacy relay source; target always uses private staging and no-overwrite publication. */
export async function publishRelayTarget(hostId: number, directory: string, name: string, blob: Blob,
  active: () => boolean, progress: ProgressCallback): Promise<{ path: string; cleanupPending: boolean }> {
  if (blob.size > SFTP_TRANSFER_MAX_BYTES) throw new Error('SFTP_TRANSFER_SIZE')
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 600_000)
  const contextCheck = setInterval(() => { if (!active()) controller.abort() }, 100)
  const signal = controller.signal
  let row: UploadState | undefined
  const context = (): void => { if (!active() || signal.aborted) throw new Error('SFTP_TRANSFER_CONTEXT') }
  try {
    context()
    row = (await api.post<UploadState>(`/sftp/${hostId}/transfers`, { directory, name, size: blob.size }, { headers: { 'idempotency-key': crypto.randomUUID() }, signal })).data
    context()
    const body = new FormData(); body.append('file', blob, name)
    const base = `/sftp/${hostId}/transfers/${row.transferId}`
    row = (await api.put<UploadState>(`${base}/content`, body, { headers: { 'Content-Type': 'multipart/form-data' }, params: { revision: row.revision }, signal, timeout: 330_000,
      onUploadProgress: event => { if (active()) progress(event.total ? Math.min(99, Math.round(event.loaded / event.total * 100)) : 0, event.loaded, event.total) } })).data
    context()
    if (!row.actions.publish) throw new Error(`${row.errorCode ?? 'SFTP_RESULT_UNKNOWN'} · ${row.transferId}`)
    row = (await api.post<UploadState>(`${base}/publish`, { revision: row.revision, conflictPolicy: 'fail' }, { signal, timeout: 330_000 })).data
    context()
    if (row.state !== 'completed' || !row.finalPath) throw new Error(`${row.errorCode ?? 'SFTP_RESULT_UNKNOWN'} · ${row.transferId}`)
    let cleanupPending = row.cleanupStatus !== 'removed'
    if (row.actions.cleanup) {
      try { row = (await api.post<UploadState>(`${base}/cleanup`, { revision: row.revision }, { signal, timeout: 330_000 })).data; cleanupPending = row.cleanupStatus !== 'removed' }
      catch { /* Publication is already confirmed; a cleanup error cannot undo that result. */ }
    }
    context()
    progress(100, blob.size, blob.size)
    return { path: row.finalPath!, cleanupPending }
  } catch (error) {
    if (row && active() && !signal.aborted) {
      // Only known pre-publication states. An uncertain HTTP result is observed first, never republished.
      try {
        let current = (await api.get<UploadState>(`/sftp/${hostId}/transfers/${row.transferId}`, { signal })).data
        context()
        if (current.state === 'completed' && current.finalPath) return { path: current.finalPath, cleanupPending: current.cleanupStatus !== 'removed' }
        if (['created', 'ready', 'conflict'].includes(current.state)) current = (await api.post<UploadState>(`/sftp/${hostId}/transfers/${row.transferId}/cancel`, { revision: current.revision }, { signal })).data
        context()
        if (current.actions.cleanup) await api.post(`/sftp/${hostId}/transfers/${row.transferId}/cleanup`, { revision: current.revision }, { signal, timeout: 330_000 })
      } catch { /* Durable reservation remains visible for reconciliation. */ }
    }
    throw error
  } finally { clearTimeout(timeout); clearInterval(contextCheck) }
}
