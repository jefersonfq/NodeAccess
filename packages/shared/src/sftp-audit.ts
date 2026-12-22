/** Conservative, bounded projection shared by API filters and presentation. */
export type SftpAuditResult = 'not_recorded' | 'invalid' | 'started' | 'in_progress' | 'paused' | 'ready' | 'conflict' | 'success_recorded' | 'failure_recorded' | 'remote_read' | 'published' | 'unknown' | 'cancelled' | 'expired'
export interface SftpAuditProjection {
  family: 'legacy' | 'session' | 'transfer' | 'invalid'
  result: SftpAuditResult
  fields: Record<string, string | number | boolean | string[]>
}
const strings = ['provider', 'action', 'operation', 'state', 'path', 'newPath', 'destinationPath', 'destinationUsername', 'errorMessage', 'errorCode', 'backupPath', 'preRestoreBackupPath', 'uploadFileName', 'diffPreviewMasked', 'diffSkippedReason', 'operationId', 'transferId', 'transport', 'requestedPath', 'finalPath', 'publicationStatus', 'integrityStatus', 'cleanupStatus', 'createdAt', 'updatedAt']
const booleans = ['success', 'completionVerified', 'deliveryVerified', 'preservedMode', 'preservedOwnership', 'preservedTimestamps', 'cancelRequested']
const counts = ['size', 'expectedBytes', 'confirmedBytes', 'revision', 'changedLines', 'addedLines', 'removedLines']
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const sha256 = /^[0-9a-f]{64}$/i
const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key)
const invalid = (): SftpAuditProjection => ({ family: 'invalid', result: 'invalid', fields: {} })

function safeFields(value: Record<string, unknown>): SftpAuditProjection['fields'] {
  const fields: SftpAuditProjection['fields'] = {}
  for (const key of strings) if (typeof value[key] === 'string' && value[key].length <= 16_384) fields[key] = value[key]
  for (const key of booleans) if (typeof value[key] === 'boolean') fields[key] = value[key]
  for (const key of counts) if (typeof value[key] === 'number' && Number.isSafeInteger(value[key]) && value[key] >= 0) fields[key] = value[key]
  for (const key of ['hostId', 'destinationHostId']) if (typeof value[key] === 'number' && Number.isSafeInteger(value[key]) && value[key] > 0) fields[key] = value[key]
  for (const key of ['hash', 'sha256']) if (typeof value[key] === 'string' && sha256.test(value[key])) fields[key] = value[key]
  for (const key of ['metadataPreservationSkipped', 'metadataPreservationErrors']) {
    const items = value[key]
    if (Array.isArray(items) && items.length <= 16 && items.every(item => typeof item === 'string' && item.length <= 1024)) fields[key] = [...items] as string[]
  }
  return fields
}

function transferResult(value: Record<string, unknown>): SftpAuditResult {
  if (typeof value.transferId !== 'string' || !uuid.test(value.transferId) || !Number.isSafeInteger(value.revision) || Number(value.revision) < 0) return 'invalid'
  if (value.state === 'completed') return value.publicationStatus === 'confirmed' && value.integrityStatus === 'verified' && typeof value.hash === 'string' && sha256.test(value.hash) ? 'published' : 'invalid'
  if (value.publicationStatus === 'confirmed') return 'invalid'
  switch (value.state) {
    case 'created': return 'started'
    case 'receiving': case 'verifying': case 'publishing': return 'in_progress'
    case 'paused': return 'paused'
    case 'ready': return 'ready'
    case 'conflict': return 'conflict'
    case 'failed': return 'failure_recorded'
    case 'cancelled': return 'cancelled'
    case 'expired': return 'expired'
    case 'unknown': return 'unknown'
    default: return 'invalid'
  }
}

function sessionResult(value: Record<string, unknown>): SftpAuditResult {
  if (typeof value.operationId !== 'string' || !uuid.test(value.operationId)) return 'invalid'
  if ((value.action !== undefined && value.action !== 'download') || (value.operation !== undefined && value.operation !== 'download')) return 'invalid'
  if (value.action !== 'download' && value.operation !== 'download') return 'invalid'
  if (value.state === 'started' && value.success === false) return 'started'
  if (value.state === 'failed' && value.success === false) return 'failure_recorded'
  if (value.state === 'completed' && value.success === true && value.completionVerified === true && value.deliveryVerified === false) return 'remote_read'
  return 'invalid'
}

export function projectSftpAudit(input: unknown): SftpAuditProjection {
  let parsed: unknown = input
  if (typeof input === 'string') {
    if (input.length > 65_536) return invalid()
    try { parsed = JSON.parse(input) } catch { return invalid() }
  }
  if (parsed === null || parsed === undefined) return { family: 'legacy', result: 'not_recorded', fields: {} }
  if (typeof parsed !== 'object' || Array.isArray(parsed)) return invalid()
  const value = parsed as Record<string, unknown>, fields = safeFields(value)
  if (own(value, 'schemaVersion')) return { family: value.schemaVersion === 2 ? 'transfer' : 'invalid', result: value.schemaVersion === 2 ? transferResult(value) : 'invalid', fields }
  if (value.transport === 'session-sftp') return { family: 'session', result: sessionResult(value), fields }
  const result: SftpAuditResult = value.state === 'started' ? 'started' : value.success === true ? 'success_recorded' : value.success === false ? 'failure_recorded' : own(value, 'success') && value.success !== null ? 'invalid' : 'not_recorded'
  return { family: 'legacy', result, fields }
}
