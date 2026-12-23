import { describe, expect, it } from 'vitest'
import { projectSftpAudit } from '../../../../packages/shared/src/sftp-audit.js'

const operationId = '5e40f152-e909-4c70-b345-9c05542498d6'
const session = { action: 'download', transport: 'session-sftp', operationId }
describe('SFTP audit historical projection', () => {
  it('distinguishes a closed paused upload from active work in the summary', () => {
    const row = { schemaVersion: 2, transferId: operationId, revision: 3, state: 'paused', confirmedBytes: 1048576 }
    expect(projectSftpAudit(row)).toMatchObject({ result: 'paused', fields: { state: 'paused', confirmedBytes: 1048576 } })
    expect(projectSftpAudit({ ...row, state: 'receiving' }).result).toBe('in_progress')
  })
  it.each([
    [undefined, 'not_recorded'], [null, 'not_recorded'], ['{', 'invalid'], [[], 'invalid'],
    [{}, 'not_recorded'], [{ success: null }, 'not_recorded'], [{ success: 'true' }, 'invalid'],
    [{ success: 0 }, 'invalid'], [{ success: true }, 'success_recorded'], [{ success: false }, 'failure_recorded'],
    [{ state: 'started', success: false }, 'started'], [{ schemaVersion: 3, success: true }, 'invalid'],
  ])('projects legacy %j conservatively', (value, result) => { expect(projectSftpAudit(value).result).toBe(result) })
  it.each([
    [{ state: 'started', success: false }, 'started'],
    [{ state: 'failed', success: false, size: 100 }, 'failure_recorded'],
    [{ state: 'completed', success: true, completionVerified: true, deliveryVerified: false }, 'remote_read'],
    [{ state: 'completed', success: true, completionVerified: true }, 'invalid'],
    [{ state: 'completed', success: true, completionVerified: 'true', deliveryVerified: false }, 'invalid'],
    [{ state: 'started', success: false, operation: 'upload' }, 'invalid'],
    [{ state: 'started', success: false, operationId: 'untrusted' }, 'invalid'],
  ])('preserves session download semantics %j', (value, result) => { expect(projectSftpAudit({ ...session, ...value }).result).toBe(result) })
  it('keeps completed and subsequent failure as independent facts', () => {
    expect([
      { ...session, state: 'completed', success: true, completionVerified: true, deliveryVerified: false },
      { ...session, state: 'failed', success: false },
    ].map(row => projectSftpAudit(row).result)).toEqual(['remote_read', 'failure_recorded'])
  })
  it('keeps explicit zero and drops invalid numbers and internal fields', () => {
    const input = { success: true, size: 0, expectedBytes: -1, confirmedBytes: 1.5, token: 'secret', tempPath: '/private', marker: 'secret', hash: 'invalid', errorMessage: '<script>error</script>' }
    expect(projectSftpAudit(input).fields).toEqual({ success: true, size: 0, errorMessage: '<script>error</script>' })
    expect(input.token).toBe('secret')
  })
  it('requires persisted confirmation and integrity for publication', () => {
    const value = { schemaVersion: 2, transferId: operationId, revision: 3, state: 'completed', publicationStatus: 'confirmed', integrityStatus: 'verified', hash: 'a'.repeat(64), cleanupStatus: 'pending' }
    expect(projectSftpAudit(value)).toMatchObject({ result: 'published', fields: { cleanupStatus: 'pending' } })
    expect(projectSftpAudit({ ...value, publicationStatus: 'unknown' }).result).toBe('invalid')
    expect(projectSftpAudit({ ...value, state: 'failed' }).result).toBe('invalid')
    expect(projectSftpAudit({ ...value, state: 'unknown', publicationStatus: 'unknown' }).result).toBe('unknown')
  })
  it('bounds serialized input and disallows inherited fields', () => {
    expect(projectSftpAudit(' '.repeat(65_537)).result).toBe('invalid')
    expect(projectSftpAudit({ schemaVersion: null, success: true }).result).toBe('invalid')
  })
})
