const test = require('node:test')
const assert = require('node:assert/strict')
const { validateSftpCoverage } = require('./sftp-transfer-review.cjs')
function capture(active, captureRunId = 'current') {
  return { captureRunId, scripts: [
    ['components/SftpTransferModal.vue', ['setup', 'browse', 'send']],
    ['services/sftp-transfer.ts', ['checkTransfer', 'transferRemoteFile']],
    ['services/terminal-sftp-download.service.ts', ['downloadViaTerminalSftp', 'readChunk']],
    ['services/terminal-sftp-channel.service.ts', ['terminalDownloadChannel']],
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
  report.scripts = report.scripts.filter(script => !script.url.endsWith('/sftp-transfer.ts'))
  assert.throws(() => validateSftpCoverage([report], 'current', 1), /Missing executed SFTP relay/)
})

for (const file of ['terminal-sftp-download.service.ts', 'terminal-sftp-channel.service.ts']) {
  for (const missing of [true, false]) {
    test('session download coverage rejects ' + (missing ? 'missing' : 'unexecuted') + ' source ' + file, () => {
      const report = capture(true)
      if (missing) report.scripts = report.scripts.filter(script => !script.url.endsWith(file))
      else {
        for (const fn of report.scripts.find(script => script.url.endsWith(file)).functions) fn.ranges = [{ count: 0 }]
      }
      assert.throws(() => validateSftpCoverage([report], 'current', 1), /Missing executed session/)
    })
  }
}
