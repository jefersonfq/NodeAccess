import { SFTP_TRANSFER_MAX_BYTES } from '@nodeaccess/shared'
import { sftpService, type ProgressCallback } from './sftp.service'
import { publishRelayTarget } from './sftp-durable-upload'

export interface RemoteFile {
  hostId: number
  sessionId?: number | null
  path: string
  name: string
  size: number
  scope: string
}
export interface TransferDestination { hostId: number; sessionId?: number | null; directory: string }
function hasUnsafePathCharacters(value: string): boolean {
  return value.includes(String.fromCharCode(0)) || value.includes('\r') || value.includes('\n')
}
export function targetFilePath(directory: string, name: string): string {
  if (!directory.startsWith('/') || hasUnsafePathCharacters(directory) || !name || name.includes('/') || hasUnsafePathCharacters(name) || name === '.' || name === '..') throw new Error('SFTP_TRANSFER_PATH')
  return directory.replace(/\/$/, '') + '/' + name
}
export async function checkTransfer(source: RemoteFile, destination: TransferDestination): Promise<string> {
  if (source.size > SFTP_TRANSFER_MAX_BYTES) throw new Error('SFTP_TRANSFER_SIZE')
  const path = targetFilePath(destination.directory, source.name)
  if (source.hostId === destination.hostId && source.path === path) throw new Error('SFTP_TRANSFER_SAME')
  const { data } = await sftpService.list(destination.hostId, destination.directory)
  if (data.entries.some(entry => entry.name === source.name)) throw new Error('SFTP_TRANSFER_EXISTS')
  return path
}
/** Browser relay; no Downloads copy, no credential sharing between servers. */
export async function transferRemoteFile(source: RemoteFile, destination: TransferDestination, active: () => boolean, phase: (value: 'download' | 'upload') => void, progress: ProgressCallback, warning: (message: string) => void = () => {}): Promise<string> {
  await checkTransfer(source, destination)
  if (!active()) throw new Error('SFTP_TRANSFER_CONTEXT')
  phase('download')
  const { data } = await sftpService.download(source.hostId, source.path, progress, { sessionId: source.sessionId, bounded: true })
  if (data.size > SFTP_TRANSFER_MAX_BYTES) throw new Error('SFTP_TRANSFER_SIZE')
  if (!active()) throw new Error('SFTP_TRANSFER_CONTEXT')
  phase('upload')
  const published = await publishRelayTarget(destination.hostId, destination.directory, source.name, data, active, progress)
  if (!active()) throw new Error('SFTP_TRANSFER_CONTEXT')
  if (published.cleanupPending) warning('Arquivo publicado; limpeza do temporário pendente. Consulte o relatório SFTP.')
  return published.path
}
