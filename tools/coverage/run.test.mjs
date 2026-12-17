import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync, chmodSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { sourceInventory, sourceFingerprint } from './inventory.mjs'
import { requiredBrowserHarnesses } from './browser.mjs'
import { runCoverage, argumentsForCoverage, executeCoverageCommand } from './run.mjs'


function fileCoverage(path, hits = 1) {
  return { path, statementMap: { 0: { start: { line: 1, column: 0 }, end: { line: 1, column: 30 } } }, s: { 0: hits },
    fnMap: { 0: { name: 'fixture', decl: { start: { line: 1, column: 0 }, end: { line: 1, column: 10 } }, loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 30 } } } }, f: { 0: hits },
    branchMap: { 0: { type: 'if', line: 1, loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 30 } }, locations: [{ start: { line: 1, column: 0 }, end: { line: 1, column: 15 } }, { start: { line: 1, column: 16 }, end: { line: 1, column: 30 } }] } }, b: { 0: [hits, hits] } }
}
function fixture(t, options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'na0090-pipeline-')); t.after(() => rmSync(root, { recursive: true, force: true }))
  const source = 'apps/backend/src/modules/demo/demo.service.ts'
  mkdirSync(join(root, 'apps/backend/src/modules/demo'), { recursive: true }); mkdirSync(join(root, 'tools'))
  const browserFile = 'apps/frontend/src/example.ts', browserSource = 'export const browser = 1\n'
  mkdirSync(join(root, 'apps/frontend/src'), { recursive: true }); writeFileSync(join(root, browserFile), browserSource)
  writeFileSync(join(root, source), 'export function fixture() { return 1 }\n')
  writeFileSync(join(root, 'tools/demo.test.mjs'), '// Test fixture only\n')
  mkdirSync(join(root, 'tools/radius'))
  writeFileSync(join(root, 'tools/radius/fullstack-lab.test.mjs'), '// RADIUS laboratory fixture only\n')
  mkdirSync(join(root, 'tools/network-access'))
  writeFileSync(join(root, 'tools/network-access/tls-lab.test.mjs'), '// Laboratory fixture only\n')
  writeFileSync(join(root, 'tools/network-access/tacacs-client.py'), 'print(1)\n')
  writeFileSync(join(root, 'tools/network-access/tls-python-coverage.py'), 'pass\n')
  execFileSync('git', ['init', '-q'], { cwd: root })
  execFileSync('git', ['-c', 'user.email=fixture@example.test', '-c', 'user.name=Fixture', 'add', '.'], { cwd: root })
  execFileSync('git', ['-c', 'user.email=fixture@example.test', '-c', 'user.name=Fixture', 'commit', '-qm', 'fixture'], { cwd: root })
  const calls = []
  const execute = (_root, args, env) => {
    calls.push(args)
    if (args.includes('--coverage')) {
      assert.equal(env.NODE_OPTIONS, undefined); assert.equal(env.NODEACCESS_NATIVE_TS_PROVENANCE, undefined)
    } else {
      assert.equal(env.NODE_OPTIONS, `--import=${new URL('./native-ts-source.mjs', import.meta.url).href}`)
      assert.equal(env.NODEACCESS_NATIVE_TS_PROVENANCE, join(root, 'coverage/native-ts-provenance.json'))
    }
    assert.equal(env.SONAR_TOKEN, undefined); assert.equal(env.SONAR_REVIEW_TOKEN, undefined)
    if (args.includes('--coverage')) {
      assert.equal(env.NODEACCESS_TLS_COVERAGE, undefined)
      assert.equal(env.NODEACCESS_COVERAGE_COLLECT, '1')
      assert.equal(env.RUN_TUNNEL_REAL, 'true')
      mkdirSync(join(root, 'coverage/vitest'), { recursive: true })
      writeFileSync(join(root, 'coverage/vitest/coverage-final.json'), JSON.stringify({ [join(root, browserFile)]: fileCoverage(join(root, browserFile)), [join(root, source)]: fileCoverage(join(root, source), options.lowCoverage ? 0 : 1), ...(options.jsonData ? { [join(root, 'tools/data.json')]: fileCoverage(join(root, 'tools/data.json')) } : {}) }))
      writeFileSync(join(root, 'coverage/vitest-tests.json'), JSON.stringify({ success: true, numPassedTests: 1, numFailedTests: 0, numPendingTests: 0, ...options.report }))
      return options.vitestFailure ? 1 : 0
    }
    assert.equal(env.NODE_V8_COVERAGE, join(root, 'coverage/node-v8'))
    if (args[0].endsWith('/tools/coverage/browser.mjs')) {
      assert.equal(env.NODEACCESS_TLS_COVERAGE, undefined)
      mkdirSync(join(root, 'coverage/browser/chromium-v8'), { recursive: true })
      const sourceMap = { version: 3, sources: ['example.ts'], sourcesContent: [browserSource], names: [], mappings: 'AAAA' }
      const code = browserSource + '\n//# sourceMappingURL=data:application/json;base64,' + Buffer.from(JSON.stringify(sourceMap)).toString('base64')
      const capture = { captureRunId: '00000000-0000-4000-8000-000000000001', origin: 'http://127.0.0.1:1234', startedAt: new Date(Date.now() - 1000).toISOString(), finishedAt: new Date(Date.now() + 1000).toISOString() }
      writeFileSync(join(root, 'coverage/browser/chromium-v8/chromium-a.json'), JSON.stringify({ ...capture, root, schemaVersion: 1, fingerprint: sourceFingerprint(root, sourceInventory(root)), capturedAt: new Date().toISOString(), excluded: {}, scripts: [{ url: capture.origin + '/src/example.ts', source: code, codeSha256: createHash('sha256').update(code).digest('hex'), functions: [{ functionName: '', isBlockCoverage: true, ranges: [{ startOffset: 0, endOffset: code.length, count: 1 }] }] }] }))
      writeFileSync(join(root, 'coverage/browser/summary.json'), JSON.stringify({ ...capture, coverageSession: 'browserSession' in options ? options.browserSession : env.NODEACCESS_COVERAGE_SESSION, status: options.browserFailure ? 'failed' : 'passed',
        harnesses: options.invalidBrowser ? [] : requiredBrowserHarnesses.filter(([name]) => name !== options.missingHarness).map(([name]) => ({ name, exitCode: 0, timedOut: false })) }))
      return options.browserFailure ? 1 : 0
    }
    assert.equal(env.NODEACCESS_TLS_COVERAGE, 'true')
    assert.equal(env.NODEACCESS_RADIUS_COVERAGE, 'true')
    assert.equal(env.NODEACCESS_TLS_COVERAGE_OUTPUT, join(root, 'coverage/tls-lab.json'))
    const pythonXml = '<coverage><class filename="tools/network-access/tacacs-client.py"/></coverage>'
    if (!options.missingPython) writeFileSync(join(root, 'coverage/python.xml'), pythonXml)
    const pythonCoverage = { sourceSha256: createHash('sha256').update('print(1)\n').digest('hex'), helperSourceSha256: createHash('sha256').update('pass\n').digest('hex'), reportSha256: createHash('sha256').update(pythonXml).digest('hex'), totalLines: 1, executedLines: 1, ...options.pythonCoverage }
    if (!options.missingLabProof) writeFileSync(env.NODEACCESS_TLS_COVERAGE_OUTPUT, options.malformedLabProof ? '{broken' : JSON.stringify({ schemaVersion: 1, runId: env.NODEACCESS_TLS_COVERAGE_RUN_ID, passed: true, isolated: true, cleanupVerified: true, checks: ['live', 'health', 'soak', 'watchdog'], pythonCoverage, ...options.labProof }))
    writeFileSync(join(root, 'coverage/node-v8/coverage-fixture.json'), JSON.stringify({ result: [] }))
    if (options.sourceDrift) writeFileSync(join(root, source), 'changed after collection\n')
    return options.nodeFailure ? 1 : 0
  }
  return { root, execute, calls, source, preflight: async () => ({ status: 'passed', failures: [] }) }
}
test('aggregate pipeline writes fresh LCOV, preserves legacy gates and strips Sonar credentials', async t => {
  const f = fixture(t)
  const result = await runCoverage({ ...f, env: { NODE_OPTIONS: '--import=unknown-loader --experimental-transform-types', SONAR_TOKEN: 'synthetic-a', SONAR_REVIEW_TOKEN: 'synthetic-b', NODEACCESS_TLS_COVERAGE: 'false', NODEACCESS_TLS_COVERAGE_RUN_ID: 'inherited', NODEACCESS_TLS_COVERAGE_OUTPUT: '/tmp/ignored' } })
  assert.equal(result.status, 'passed'); assert.equal(result.legacy.passed, true)
  assert.equal(result.nativeTypeScript.nodeVersion, process.versions.node)
  assert.equal(result.nativeTypeScript.mode, 'strip')
  assert.equal(result.nativeTypeScript.sourceHashes[f.source], createHash('sha256').update(readFileSync(join(f.root, f.source))).digest('hex'))
  assert.equal(result.newCoverage.status, 'not_requested'); assert.equal(f.calls.length, 3)
  assert.match(readFileSync(join(f.root, 'coverage/lcov.info'), 'utf8'), /SF:apps\/backend/)
  assert.equal(JSON.parse(readFileSync(join(f.root, 'coverage/summary.json'))).head, result.head)
})
for (const [scenario, options, expected] of [
  ['Vitest failure', { vitestFailure: true }, 'VITEST_TESTS_FAILED'],
  ['Node failure', { nodeFailure: true }, 'NODE_TESTS_FAILED'],
  ['browser failure', { browserFailure: true }, 'BROWSER_TESTS_FAILED'],
  ['unverified browser result', { invalidBrowser: true }, 'BROWSER_RESULT_NOT_VERIFIED'],
  ['source drift', { sourceDrift: true }, 'SOURCE_CHANGED_DURING_COVERAGE'],
  ['legacy deficit', { lowCoverage: true }, 'LEGACY_LINES_BELOW_70'],
]) test(`aggregate never overrides ${scenario}`, async t => {
  const f = fixture(t, options), result = await runCoverage(f)
  assert.equal(result.status, 'failed'); assert.ok(result.failures.includes(expected))
})
test('invalid base is rejected before collectors and command options cannot override thresholds', async t => {
  const f = fixture(t), result = await runCoverage({ ...f, base: 'deadbee' })
  assert.equal(result.status, 'failed'); assert.equal(f.calls.length, 0)
  assert.deepEqual(argumentsForCoverage([]), {})
  assert.deepEqual(argumentsForCoverage(['--base', 'deadbee']), { base: 'deadbee' })
  assert.throws(() => argumentsForCoverage(['--threshold', '0']))
})

for (const report of [{ success: false }, { numPassedTests: 0 }, { numPassedTests: null }]) {
  test(`rejects unverifiable test results ${JSON.stringify(report)}`, async t => {
    const f = fixture(t, { report }), result = await runCoverage(f)
    assert.equal(result.status, 'failed'); assert.ok(result.failures.includes('VITEST_RESULT_NOT_VERIFIED'))
  })
}
test('base-aware run fails on uncovered additions and records a verified passing diff', async t => {
  const f = fixture(t)
  const base = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: f.root, encoding: 'utf8' }).trim()
  let result = await runCoverage({ ...f, base })
  assert.equal(result.status, 'passed'); assert.equal(result.newCoverage.percent, 100)
  writeFileSync(join(f.root, 'tools/missing.mjs'), 'export const untested = true')
  result = await runCoverage({ ...f, base })
  assert.equal(result.status, 'failed'); assert.ok(result.failures.includes('NEW_COVERAGE_BELOW_80_OR_INCOMPLETE'))
  assert.deepEqual(result.newCoverage.missing, ['tools/missing.mjs'])
})
test('missing Node suites and corrupted artifacts fail closed', async t => {
  const f = fixture(t)
  rmSync(join(f.root, 'tools/demo.test.mjs'))
  rmSync(join(f.root, 'tools/radius/fullstack-lab.test.mjs'))
  rmSync(join(f.root, 'tools/network-access/tls-lab.test.mjs'))
  let result = await runCoverage(f)
  assert.equal(result.status, 'failed'); assert.match(result.error, /No Node test/)
  const g = fixture(t)
  result = await runCoverage({ ...g, execute(...args) {
    const code = g.execute(...args)
    if (args[1].includes('--test')) writeFileSync(join(g.root, 'coverage/node-v8/coverage-fixture.json'), '{broken')
    return code
  } })
  assert.equal(result.status, 'failed'); assert.ok(result.failures.includes('COVERAGE_PIPELINE_FAILED'))
})
test('real subprocess collector failures remain visible and produce a failure summary', async t => {
  const f = fixture(t)
  // No fake Vitest executable exists: the actual Node subprocess must fail.
  const result = await runCoverage({ root: f.root, preflight: f.preflight })
  assert.equal(result.status, 'failed'); assert.equal(result.collectors.vitest.exitCode, 1)
  assert.ok(result.failures.includes('VITEST_TESTS_FAILED'))
  assert.match(readFileSync(join(f.root, 'coverage/vitest.log'), 'utf8'), /MODULE_NOT_FOUND/)
})

for (const [name, source, expected, timeoutMs] of [
  ['success', 'process.exitCode = 0', { status: 0, signal: null, errorCode: null }, 5000],
  ['nonzero', 'process.exitCode = 7', { status: 7, signal: null, errorCode: null }, 5000],
  ['signal', "process.kill(process.pid, 'SIGTERM')", { status: null, signal: 'SIGTERM', errorCode: null }, 5000],
  ['timeout', 'setInterval(() => {}, 1000)', { status: null, signal: 'SIGTERM', errorCode: 'ETIMEDOUT' }, 50],
]) test(`collector process diagnostics preserve ${name} without exposing environment`, { skip: process.platform === 'win32' }, t => {
  const root = mkdtempSync(join(tmpdir(), 'na0203-process-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const script = join(root, 'fixture.mjs'), log = join(root, 'fixture.log')
  writeFileSync(script, source)
  const code = executeCoverageCommand(root, [script], { ...process.env, PRIVATE_DIAGNOSTIC_FIXTURE: 'do-not-log-this-value' }, log, timeoutMs)
  const text = readFileSync(log, 'utf8'), { collectorProcess } = JSON.parse(text.trim())
  assert.deepEqual({ status: collectorProcess.status, signal: collectorProcess.signal, errorCode: collectorProcess.errorCode }, expected)
  assert.equal(code, expected.status ?? 1)
  assert.ok(Number.isSafeInteger(collectorProcess.durationMs) && collectorProcess.durationMs >= 0)
  assert.doesNotMatch(text, /do-not-log-this-value|PRIVATE_DIAGNOSTIC_FIXTURE|fixture\.mjs/)
})

test('Vite JSON import data is explicitly listed separately, while every executable source remains required', async t => {
  const f = fixture(t, { jsonData: true }), result = await runCoverage(f)
  assert.equal(result.status, 'passed')
  assert.deepEqual(result.dataArtifacts, ['tools/data.json'])
  assert.equal(result.inventory.count, result.inventory.reportedCount)
  assert.deepEqual(result.inventory.missing, [])
  assert.doesNotMatch(readFileSync(join(f.root, 'coverage/lcov.info'), 'utf8'), /data.json/)
})


test('aggregate rejects a symlinked coverage root before cleanup or collector execution', async t => {
  const f = fixture(t), outside = mkdtempSync(join(tmpdir(), 'na0117-outside-'))
  t.after(() => rmSync(outside, { recursive: true, force: true }))
  chmodSync(outside, 0o755)
  mkdirSync(join(outside, 'vitest')); writeFileSync(join(outside, 'vitest/preserve'), 'synthetic fixture')
  symlinkSync(outside, join(f.root, 'coverage'), 'dir')
  await assert.rejects(runCoverage(f), /Unsafe coverage output/)
  assert.equal(f.calls.length, 0)
  assert.equal(statSync(outside).mode & 0o777, 0o755)
  assert.equal(readFileSync(join(outside, 'vitest/preserve'), 'utf8'), 'synthetic fixture')
})

for (const missingHarness of ['ha', 'audit-input', 'highlight-budget']) {
  test(`aggregate rejects a passed browser report missing ${missingHarness}`, async t => {
    const f = fixture(t, { missingHarness }), result = await runCoverage(f)
    assert.equal(result.status, 'failed')
    assert.ok(result.failures.includes('BROWSER_RESULT_NOT_VERIFIED'))
  })
}

for (const [label, options] of [
  ['missing', { missingLabProof: true }], ['malformed', { malformedLabProof: true }],
  ['stale', { labProof: { runId: 'previous' } }], ['failed', { labProof: { passed: false } }],
  ['not isolated', { labProof: { isolated: false } }], ['cleanup incomplete', { labProof: { cleanupVerified: false } }],
  ['incomplete', { labProof: { checks: ['live'] } }], ['duplicate', { labProof: { checks: ['live', 'live', 'live', 'live'] } }],
]) test(`rejects ${label} TLS laboratory proof despite exit zero`, async t => {
  const f = fixture(t, options), result = await runCoverage(f)
  assert.equal(result.status, 'failed'); assert.ok(result.failures.includes('TLS_LABORATORY_NOT_VERIFIED'))
})
test('required TLS laboratory cannot disappear from discovered Node tests', async t => {
  const f = fixture(t)
  rmSync(join(f.root, 'tools/network-access/tls-lab.test.mjs'))
  const result = await runCoverage(f)
  assert.equal(result.status, 'failed'); assert.match(result.error, /Required TLS laboratory test missing/)
})

for (const [label, options] of [
  ['missing report', { missingPython: true }], ['stale source', { pythonCoverage: { sourceSha256: 'stale' } }],
  ['stale helper', { pythonCoverage: { helperSourceSha256: 'stale' } }],
  ['stale report', { pythonCoverage: { reportSha256: 'stale' } }], ['no execution', { pythonCoverage: { executedLines: 0 } }],
  ['impossible totals', { pythonCoverage: { totalLines: 0 } }],
]) test(`rejects Python coverage with ${label}`, async t => {
  const f = fixture(t, options), result = await runCoverage(f)
  assert.equal(result.status, 'failed'); assert.ok(result.failures.includes('PYTHON_COVERAGE_NOT_VERIFIED'))
})

for (const browserSession of [null, 'stale-run']) test(`delegated terminal requires current coverage session: ${browserSession}`, async t => {
  const f = fixture(t, { browserSession })
  const result = await runCoverage(f)
  assert.equal(result.status, 'failed')
  assert.ok(result.failures.includes('BROWSER_RESULT_NOT_VERIFIED'))
})
test('delegation does not permit omitting the terminal collector', async t => {
  const f = fixture(t, { missingHarness: 'terminal' }), result = await runCoverage(f)
  assert.equal(result.status, 'failed')
  assert.ok(result.failures.includes('BROWSER_RESULT_NOT_VERIFIED'))
})

test('invalid environment stops before every expensive collector and preserves safe diagnostics', async t => {
  const f = fixture(t)
  const result = await runCoverage({ ...f, preflight: async () => ({ status: 'failed', failures: [{ code: 'PREFLIGHT_STORAGE', advice: 'Review permissions' }] }) })
  assert.equal(result.status, 'failed')
  assert.deepEqual(f.calls, [])
  assert.ok(result.failures.includes('ENVIRONMENT_PREFLIGHT_FAILED'))
  assert.equal(result.preflight.failures[0].code, 'PREFLIGHT_STORAGE')
})

test('preflight rejection does not require Git or writable coverage output', async t => {
  const root = mkdtempSync(join(tmpdir(), 'na0180-denied-'))
  mkdirSync(join(root, 'coverage')); chmodSync(join(root, 'coverage'), 0o500)
  t.after(() => { chmodSync(join(root, 'coverage'), 0o700); rmSync(root, { recursive: true, force: true }) })
  let calls = 0
  const result = await runCoverage({ root, execute: () => { calls++; throw new Error('must not execute') },
    preflight: async () => ({ status: 'failed', failures: [{ code: 'PREFLIGHT_STORAGE', advice: 'Review permissions' }] }) })
  assert.equal(result.status, 'failed'); assert.equal(calls, 0)
  if (process.getuid?.() !== 0) assert.equal(result.reportWritten, false)
  assert.equal(result.preflight.failures[0].code, 'PREFLIGHT_STORAGE')
})

test('fresh structured Node failure reaches sanitized CI without changing child status', async t => {
  const { coverageDiagnostics } = await import('../sonarqube/ci-coverage-diagnostics.mjs')
  const f = fixture(t, { nodeFailure: true })
  mkdirSync(join(f.root, 'coverage'))
  writeFileSync(join(f.root, 'coverage/node-tests.json'), 'stale-secret')
  const execute = (root, args, env, log) => {
    const code = f.execute(root, args, env, log)
    if (args.includes('--test')) {
      assert.ok(args.includes('--test-concurrency=2'))
      assert.ok(args.includes('--test-reporter=spec'))
      assert.ok(args.includes('--test-reporter-destination=stdout'))
      assert.ok(args.includes('--test-reporter=' + join(root, 'tools/coverage/node-reporter.mjs')))
      assert.throws(() => readFileSync(join(root, 'coverage/node-tests.json')), { code: 'ENOENT' })
      const input = JSON.parse(readFileSync(join(root, 'coverage/node-test-input.json')))
      assert.deepEqual(input.files, ['tools/demo.test.mjs', 'tools/network-access/tls-lab.test.mjs', 'tools/radius/fullstack-lab.test.mjs'])
      writeFileSync(join(root, 'coverage/node-tests.json'), JSON.stringify({
        runId: input.runId, complete: true, truncated: false, tests: 2, passed: 1, failed: 1, cancelled: 0, skipped: 0, todo: 0, suites: 0,
        failures: [{ file: input.files[0], line: 2, column: 3, category: 'TEST_CODE_FAILURE', name: 'private-secret', stack: 'private-secret' }],
        message: 'private-secret',
      }))
    }
    return code
  }
  const result = await runCoverage({ ...f, execute })
  assert.equal(result.status, 'failed'); assert.ok(result.failures.includes('NODE_TESTS_FAILED'))
  assert.equal(result.collectors.node.exitCode, 1)
  assert.equal(result.collectors.node.failed, 1)
  const ci = coverageDiagnostics(f.root)
  assert.equal(ci.collectors.node.diagnostic.complete, true)
  assert.deepEqual(ci.collectors.node.diagnostic.failures, [{ file: 'tools/demo.test.mjs', line: 2, column: 3, category: 'TEST_CODE_FAILURE' }])
  assert.equal(JSON.stringify(ci).includes('private-secret'), false)
  assert.equal(JSON.stringify(ci).includes(result.coverageSession), false)
  assert.ok(ci.failures.includes('NODE_TESTS_FAILED'))
})
