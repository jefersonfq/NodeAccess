const test = require('node:test')
const assert = require('node:assert/strict')
const { validateSftpCoverage } = require('./sftp-transfer-review.cjs')
function capture(active, captureRunId = 'current') {
  return { captureRunId, scripts: [
    ['components/SftpTransferModal.vue', ['setup', 'browse', 'send']],
    ['services/sftp-transfer.ts', ['checkTransfer', 'transferRemoteFile']],
  ].map(([path, names]) => ({ url: 'http://127.0.0.1:5191/src/' + path, functions: names.map(functionName => ({ functionName, ranges: [{ count: active ? 1 : 0 }] })) })) }
}
test('SFTP coverage retains earlier modal execution after navigation to an inactive context', () => {
  assert.doesNotThrow(() => validateSftpCoverage([capture(true), capture(false)], 'current', 2))
})
test('SFTP coverage rejects final-context-only capture even when functional assertions passed', () => {
  assert.throws(() => validateSftpCoverage([capture(false)], 'current', 2), /Each SFTP navigation/)
  assert.throws(() => validateSftpCoverage([capture(false), capture(false)], 'current', 2), /Missing executed SFTP modal/)
})
test('SFTP coverage rejects stale capture identity and missing relay execution', () => {
  assert.throws(() => validateSftpCoverage([capture(true, 'old')], 'current', 1), /current run/)
  const report = capture(true)
  report.scripts.pop()
  assert.throws(() => validateSftpCoverage([report], 'current', 1), /Missing executed SFTP relay/)
})
