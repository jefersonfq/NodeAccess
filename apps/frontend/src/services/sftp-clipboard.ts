import { shallowRef } from 'vue'
import type { RemoteFile } from './sftp-transfer'

export const REMOTE_FILE_MIME = 'application/x-nodeaccess-file'
const copied = shallowRef<{ token: string; file: RemoteFile } | null>(null)
export function copyRemoteFile(file: RemoteFile): string {
  const token = crypto.randomUUID()
  copied.value = { token, file: { ...file } }
  return token
}
export function getRemoteFile(scope: string, token?: string): RemoteFile | null {
  const value = copied.value
  if (!scope || value?.file.scope !== scope || (token !== undefined && value.token !== token)) return null
  return { ...value.file }
}
export function clearRemoteFile(): void { copied.value = null }
export { copied as remoteClipboard }

if (typeof window !== 'undefined') window.addEventListener('nodeaccess:tenant-context-changed', clearRemoteFile)
