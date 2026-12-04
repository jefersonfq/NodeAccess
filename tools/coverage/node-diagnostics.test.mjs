import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { collectNodeDiagnostic, sanitizeNodeDiagnostic, readNodeDiagnostic, nodeDiagnosticInput } from './node-diagnostics.mjs'
const runId = '11111111-1111-4111-8111-111111111111', file = 'tools/sample.test.mjs'
const counts = { tests: 1, passed: 0, failed: 1, cancelled: 0, skipped: 0, todo: 0, suites: 0 }
const final = { type: 'test:summary', data: { counts } }
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'node-diagnostic-'))
  mkdirSync(join(root, 'coverage')); mkdirSync(join(root, 'tools'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}
const fail = (overrides = {}) => ({ type: 'test:fail', data: { file, line: 3, column: 2,
  name: 'secret', details: { error: { failureType: 'testCodeFailure', message: 'secret', stack: 'secret', cause: 'secret' } }, ...overrides } })
test('structured failures use only exact files, coordinates and enums; no names or errors escape', async () => {
  const result = await collectNodeDiagnostic([null, {}, fail(), fail({ file: '/secret/file', line: -1, column: '2', details: { error: { failureType: 'secret' } } }), final], { root: '/repo', runId, files: [file] })
  assert.equal(result.complete, true)
  assert.deepEqual(result.failures, [{ file, line: 3, column: 2, category: 'TEST_CODE_FAILURE' }, { category: 'UNKNOWN' }])
  assert.equal(JSON.stringify(result).includes('secret'), false)
  assert.equal(result.failed, 1)
  const safe = sanitizeNodeDiagnostic({ ...result, runId: 'secret', extra: 'secret', failures: [...result.failures, { file: 'secret', category: 'secret', line: 1000001 }] }, [file])
  assert.equal(JSON.stringify(safe).includes('secret'), false)
})
test('only final summary proves completion; failure list and counts are bounded', async () => {
  const options = { root: '/repo', runId, files: [file] }
  assert.equal((await collectNodeDiagnostic([{ ...final, data: { ...final.data, file } }], options)).complete, false)
  assert.equal((await collectNodeDiagnostic([{ ...final, data: { counts: { ...counts, failed: '1' } } }], options)).complete, false)
  const result = await collectNodeDiagnostic([...Array.from({ length: 18 }, () => fail()), { ...final, data: { counts: { ...counts, tests: 2000000 } } }], options)
  assert.equal(result.failures.length, 16); assert.equal(result.truncated, true); assert.equal(result.tests, 1000000)
  const safe = sanitizeNodeDiagnostic({ ...result, failures: [...result.failures, null], failed: -1 }, [file])
  assert.equal(safe.complete, false); assert.equal(safe.failures.length, 16)
})
test('bounded readers reject stale, malformed, unsafe and oversized reports without following paths', t => {
  const root = fixture(t), output = join(root, 'coverage/node-tests.json'), input = join(root, 'coverage/node-test-input.json')
  assert.equal(readNodeDiagnostic(root, runId, [file]).reportRead, 'missing')
  writeFileSync(output, '{'); assert.equal(readNodeDiagnostic(root, runId, [file]).reportRead, 'invalid')
  writeFileSync(output, 'x'.repeat(16385)); assert.equal(readNodeDiagnostic(root, runId, [file]).reportRead, 'too_large')
  writeFileSync(output, JSON.stringify({ runId: 'secret' })); assert.equal(readNodeDiagnostic(root, runId, [file]).reportRead, 'run_mismatch')
  writeFileSync(output, JSON.stringify({ runId, complete: true, failures: [], ...counts }))
  assert.equal(readNodeDiagnostic(root, runId, [file]).complete, true)
  rmSync(output); symlinkSync(input, output)
  assert.equal(readNodeDiagnostic(root, runId, [file]).reportRead, 'not_regular')
  rmSync(output); mkdirSync(output)
  assert.equal(readNodeDiagnostic(root, runId, [file]).reportRead, 'not_regular')
  assert.equal(nodeDiagnosticInput(root), undefined)
  for (const value of [{ runId: 'secret', files: [file] }, { runId, files: ['tools/../secret.test.mjs'] }, { runId, files: Array(2049).fill(file) }, { runId, files: [3] }]) {
    writeFileSync(input, JSON.stringify(value)); assert.equal(nodeDiagnosticInput(root), undefined)
  }
  writeFileSync(input, JSON.stringify({ runId, files: [file] })); assert.deepEqual(nodeDiagnosticInput(root), { runId, files: [file] })
})
test('real Node reporters preserve success, assertion, timeout and process exit statuses', t => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT
  const root = fixture(t), reporter = fileURLToPath(new URL('./node-reporter.mjs', import.meta.url))
  writeFileSync(join(root, 'coverage/node-test-input.json'), JSON.stringify({ runId, files: [file] }))
  for (const [kind, body, exit, category] of [
    ['success', "import test from 'node:test';test('secret',()=>{})", 0, undefined],
    ['assertion', "import test from 'node:test';import assert from 'node:assert/strict';test('secret',()=>assert.equal(1,2))", 1, 'TEST_CODE_FAILURE'],
    ['timeout', "import test from 'node:test';test('secret',{timeout:5},async()=>new Promise(r=>setTimeout(r,25)))", 1, 'TIMEOUT'],
    ['process', 'process.exit(3)', 1, 'TEST_CODE_FAILURE'],
  ]) {
    writeFileSync(join(root, file), body)
    const result = spawnSync(process.execPath, ['--test', '--test-concurrency=2', '--test-reporter=spec', '--test-reporter-destination=stdout',
      '--test-reporter=' + reporter, '--test-reporter-destination=' + join(root, 'coverage/node-tests.json'), file], { cwd: root, env, encoding: 'utf8', timeout: 10000 })
    assert.equal(result.status, exit, kind)
    const report = readNodeDiagnostic(root, runId, [file])
    assert.equal(report.complete, true, kind)
    assert.equal(report.failures[0]?.category, category, kind)
    assert.equal(report.failures[0]?.file, category ? file : undefined)
    assert.equal(readFileSync(join(root, 'coverage/node-tests.json'), 'utf8').includes('secret'), false)
  }
})
