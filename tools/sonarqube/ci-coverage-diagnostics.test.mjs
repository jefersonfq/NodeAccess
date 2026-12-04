import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { coverageDiagnostics, BROWSER_HARNESSES } from './ci-coverage-diagnostics.mjs'
import { requiredBrowserHarnesses } from '../coverage/browser.mjs'
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'coverage-diagnostic-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(join(root, 'coverage'))
  return { root, write: value => writeFileSync(join(root, 'coverage/summary.json'), JSON.stringify(value)) }
}
test('missing, empty and nonregular artifacts are explicit without paths', t => {
  const f = fixture(t)
  assert.deepEqual(coverageDiagnostics(f.root), { artifacts: { lcov: 'missing', summary: 'missing' } })
  writeFileSync(join(f.root, 'coverage/lcov.info'), '')
  symlinkSync('/not-a-report', join(f.root, 'coverage/summary.json'))
  assert.deepEqual(coverageDiagnostics(f.root), { artifacts: { lcov: 'empty', summary: 'not_regular' } })
})
test('collector codes and counts survive while tokens, paths and arbitrary messages do not', t => {
  const f = fixture(t), secret = 'private-token-and-path'
  f.write({ status: 'failed', failures: ['BROWSER_TESTS_FAILED', 'COVERAGE_PIPELINE_FAILED', secret],
    error: `ENOENT: ${secret}`, extra: secret, collectors: {
      vitest: { exitCode: 0, passed: 12, failed: 0, skipped: 1, stdout: secret },
      node: { exitCode: 1, testFiles: 4 }, browser: { exitCode: 1, status: 'failed', harnesses: [{ name: secret, error: secret }] },
      [secret]: { exitCode: 1 },
    } })
  const result = coverageDiagnostics(f.root)
  assert.deepEqual(result.collectors, { vitest: { exitCode: 0, passed: 12, failed: 0, skipped: 1 }, node: { exitCode: 1, testFiles: 4 }, browser: { exitCode: 1, status: 'failed', errorCategory: 'UNCLASSIFIED', harnesses: [] } })
  assert.deepEqual(result.failures, ['BROWSER_TESTS_FAILED', 'COVERAGE_PIPELINE_FAILED'])
  assert.equal(result.hasUnrecognizedFailures, true)
  assert.equal(result.errorCategory, 'FILE_MISSING')
  assert.equal(JSON.stringify(result).includes(secret), false)
})
test('malicious status, numeric strings and error objects never propagate', t => {
  const f = fixture(t)
  f.write({ status: 'secret', failures: 'secret', error: { secret: 'token' }, collectors: { vitest: { exitCode: 256, passed: -1, failed: 'secret', skipped: 1.5, testFiles: 1e100, status: 'secret' } } })
  const result = coverageDiagnostics(f.root)
  assert.equal(result.status, 'unknown'); assert.deepEqual(result.collectors.vitest, {})
  assert.equal(result.errorCategory, 'UNCLASSIFIED'); assert.doesNotMatch(JSON.stringify(result), /secret|token/)
})
for (const [input, expected] of [['EACCES: private-path', 'FILE_ACCESS_DENIED'], ['EPERM: private-path', 'FILE_ACCESS_DENIED'], ['Chromium coverage was not produced', 'BROWSER_COVERAGE_MISSING'], ['Chromium capture provenance invalid', 'BROWSER_PROVENANCE_INVALID'], ['arbitrary token', 'UNCLASSIFIED']]) {
  test(`diagnostic maps known error category ${expected}`, t => {
    const f = fixture(t); f.write({ status: 'passed', error: input })
    assert.equal(coverageDiagnostics(f.root).errorCategory, expected)
  })
}
test('invalid or excessive JSON does not publish bytes or block cleanup', t => {
  const f = fixture(t), file = join(f.root, 'coverage/summary.json')
  writeFileSync(file, 'secret invalid JSON'); assert.equal(coverageDiagnostics(f.root).summaryRead, 'invalid')
  writeFileSync(file, 's'.repeat(2 * 1024 * 1024 + 1)); assert.equal(coverageDiagnostics(f.root).summaryRead, 'too_large')
  writeFileSync(file, 'null'); assert.equal(coverageDiagnostics(f.root).status, 'unknown')
})

test('browser phases and five known harnesses retain actionable facts without free text', t => {
  const f = fixture(t)
  f.write({ collectors: { browser: { phase: 'harness', error: 'Browser coverage harness failed: frontend',
    harnesses: [{ name: 'frontend', exitCode: 1, timedOut: false, error: 'private-token' },
      { name: 'unknown-private-path', exitCode: 2 }, { name: 'terminal', exitCode: 0, timedOut: true },
      { name: 'frontend', exitCode: 99 }, { name: 'flows', exitCode: 'secret', timedOut: 'secret' }] } } })
  const result = coverageDiagnostics(f.root).collectors.browser
  assert.deepEqual(result, { phase: 'harness', errorCategory: 'BROWSER_HARNESS_FAILED', harnesses: [
    { name: 'frontend', exitCode: 1, timedOut: false }, { name: 'terminal', exitCode: 0, timedOut: true }, { name: 'flows' }] })
  assert.doesNotMatch(JSON.stringify(result), /private|secret|99/)
  f.write({ collectors: { browser: { phase: 'private-path', error: 'Browser coverage harness failed: private-token', harnesses: [null] } } })
  assert.deepEqual(coverageDiagnostics(f.root).collectors.browser, { errorCategory: 'UNCLASSIFIED', harnesses: [] })
})
for (const [error, category] of [
  ['Browser fixture dependencies did not become ready', 'BROWSER_DEPENDENCIES_NOT_READY'],
  ['Browser fixture must bind loopback', 'BROWSER_BIND_NOT_LOOPBACK'],
  ['Browser fixture cleanup failed', 'BROWSER_CLEANUP_FAILED'],
]) test(`browser error maps exact category ${category}`, t => {
  const f = fixture(t); f.write({ collectors: { browser: { error } } })
  assert.equal(coverageDiagnostics(f.root).collectors.browser.errorCategory, category)
})

test('flow failure retains only known stage and class through CI projection', t => {
  const f = fixture(t)
  f.write({ collectors: { browser: { harnesses: [{ name: 'flows', exitCode: 1, timedOut: false, failure: { stage: 'hosts-destination', category: 'ASSERTION', message: 'PRIVATE', stack: 'PRIVATE' } }] } } })
  assert.deepEqual(coverageDiagnostics(f.root).collectors.browser.harnesses, [{ name: 'flows', exitCode: 1, timedOut: false, failure: { stage: 'hosts-destination', category: 'ASSERTION' } }])
  f.write({ collectors: { browser: { harnesses: [{ name: 'flows', failure: { stage: 'PRIVATE', category: 'OTHER' } }, { name: 'frontend', failure: { stage: 'setup', category: 'OTHER' } }] } } })
  assert.deepEqual(coverageDiagnostics(f.root).collectors.browser.harnesses, [{ name: 'frontend' }, { name: 'flows' }])
})

test('CI revalidates generic stack coordinates and keeps structured flow failure independently', t => {
  const f = fixture(t)
  f.write({ collectors: { browser: { harnesses: [
    { name: 'frontend', exitCode: 1, diagnostic: { category: 'ASSERTION', line: 137, column: 5, message: 'PRIVATE' } },
    { name: 'table', diagnostic: { category: 'OTHER', line: 'PRIVATE', column: 1 } },
    { name: 'flows', failure: { stage: 'jira', category: 'TIMEOUT' }, diagnostic: { category: 'TIMEOUT', line: 4, column: 3 } },
  ] } } })
  assert.deepEqual(coverageDiagnostics(f.root).collectors.browser.harnesses, [
    { name: 'frontend', exitCode: 1, diagnostic: { category: 'ASSERTION', line: 137, column: 5 } },
    { name: 'table' },
    { name: 'flows', failure: { stage: 'jira', category: 'TIMEOUT' }, diagnostic: { category: 'TIMEOUT', line: 4, column: 3 } },
  ])
})

test('additional harness diagnostics preserve exact names and capture modes only', t => {
  const f = fixture(t)
  for (const name of ['ha', 'audit-input', 'tacacs-tls', 'highlight-budget', 'vault-extension', 'vault-sites', 'vault-adoption', 'vault-site-assistance', 'vault-site-terminal', 'vault-sites-volume', 'vault-site-assistance-dom']) {
    f.write({ collectors: { browser: { error: `Browser coverage harness failed: ${name}`, harnesses: [
      { name, exitCode: 7, timedOut: false, coverageMode: 'node-only', diagnostic: { category: 'ASSERTION', line: 2, column: 3, raw: 'PRIVATE' } },
      { name: `${name}-PRIVATE`, coverageMode: 'PRIVATE' },
    ] } } })
    assert.deepEqual(coverageDiagnostics(f.root).collectors.browser, { errorCategory: 'BROWSER_HARNESS_FAILED', harnesses: [
      { name, exitCode: 7, coverageMode: 'node-only', timedOut: false, diagnostic: { category: 'ASSERTION', line: 2, column: 3 } },
    ] })
  }
  f.write({ collectors: { browser: { harnesses: [{ name: 'ha', coverageMode: 'PRIVATE' }, { name: 'audit-input', coverageMode: 'node-and-browser' }] } } })
  assert.deepEqual(coverageDiagnostics(f.root).collectors.browser.harnesses, [{ name: 'ha' }, { name: 'audit-input', coverageMode: 'node-and-browser' }])
})

test('TLS and Python verification diagnostics retain booleans and known failures only', t => {
  const f = fixture(t)
  f.write({ failures: ['TLS_LABORATORY_NOT_VERIFIED', 'PYTHON_COVERAGE_NOT_VERIFIED'], collectors: { node: { tlsLaboratoryVerified: false, pythonCoverageVerified: true, private: 'PRIVATE' } } })
  const result = coverageDiagnostics(f.root)
  assert.deepEqual(result.failures, ['TLS_LABORATORY_NOT_VERIFIED', 'PYTHON_COVERAGE_NOT_VERIFIED'])
  assert.equal(result.hasUnrecognizedFailures, false)
  assert.deepEqual(result.collectors.node, { tlsLaboratoryVerified: false, pythonCoverageVerified: true })
  f.write({ collectors: { node: { tlsLaboratoryVerified: 'PRIVATE', pythonCoverageVerified: 1 } } })
  assert.deepEqual(coverageDiagnostics(f.root).collectors.node, {})
})


test('security-center diagnostics preserve outcome and sanitize free text', t => {
  const f = fixture(t)
  f.write({ collectors: { browser: { error: 'Browser coverage harness failed: security-center', harnesses: [
    { name: 'security-center', exitCode: 1, timedOut: false, error: 'PRIVATE', command: 'PRIVATE' },
  ] } } })
  assert.deepEqual(coverageDiagnostics(f.root).collectors.browser, {
    errorCategory: 'BROWSER_HARNESS_FAILED',
    harnesses: [{ name: 'security-center', exitCode: 1, timedOut: false }],
  })
})


test('preflight failure remains actionable without LCOV and excludes untrusted advice', t => {
  const f = fixture(t)
  const codes = ['PREFLIGHT_NODE', 'PREFLIGHT_GIT', 'PREFLIGHT_OPENSSL', 'PREFLIGHT_STORAGE', 'PREFLIGHT_LOOPBACK', 'PREFLIGHT_CHROMIUM', 'PREFLIGHT_CLEANUP']
  f.write({ status: 'failed', failures: ['ENVIRONMENT_PREFLIGHT_FAILED'], preflight: {
    status: 'failed', failures: [...codes, 'PRIVATE-code', codes[0]].map(code => ({ code, advice: 'PRIVATE-advice', path: '/PRIVATE/path' })), stdout: 'PRIVATE-output',
  } })
  const result = coverageDiagnostics(f.root)
  assert.equal(result.artifacts.lcov, 'missing')
  assert.deepEqual(result.failures, ['ENVIRONMENT_PREFLIGHT_FAILED'])
  assert.equal(result.hasUnrecognizedFailures, false)
  assert.deepEqual(result.preflight, { status: 'failed', failures: codes, hasUnrecognizedFailures: true })
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|advice|stdout/)
})

test('preflight projection rejects malicious status and malformed failure entries', t => {
  const f = fixture(t)
  f.write({ preflight: { status: 'PRIVATE', failures: [null, 'PREFLIGHT_NODE', { code: { PRIVATE: true } }, { code: 'PREFLIGHT_STORAGE', advice: 'PRIVATE' }] } })
  assert.deepEqual(coverageDiagnostics(f.root).preflight, { status: 'unknown', failures: ['PREFLIGHT_STORAGE'], hasUnrecognizedFailures: true })
  for (const preflight of [null, 'PRIVATE', { status: 'passed', failures: 'PRIVATE' }]) {
    f.write({ preflight })
    const result = coverageDiagnostics(f.root).preflight
    assert.deepEqual(result.failures, [])
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE/)
  }
})

test('NA-0203: sanitized harness names follow every required browser harness', () => {
  assert.deepEqual([...BROWSER_HARNESSES], requiredBrowserHarnesses.map(([name]) => name))
})

test('failed vault fixture diagnostics survive CI without arbitrary data or a passing status', t => {
  const f = fixture(t)
  const safe = { category: 'SCHEMA_VALIDATION', method: 'POST', route: '/api/v1/vault-security/extension/sites/create', phase: 'interaction' }
  const write = diagnostic => f.write({ status: 'failed', failures: ['BROWSER_TESTS_FAILED'], collectors: {
    browser: { status: 'failed', exitCode: 1, harnesses: [{ name: 'vault-sites', exitCode: 1, diagnostic: {
      category: 'OTHER', line: 430, column: 3, fixture: diagnostic,
    } }] },
  } })
  write({ ...safe, message: 'PRIVATE', stack: 'PRIVATE', body: 'PRIVATE', headers: 'PRIVATE' })
  let result = coverageDiagnostics(f.root)
  assert.equal(result.status, 'failed')
  assert.deepEqual(result.failures, ['BROWSER_TESTS_FAILED'])
  assert.equal(result.collectors.browser.harnesses[0].exitCode, 1)
  assert.deepEqual(result.collectors.browser.harnesses[0].diagnostic.fixture, safe)
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/)
  write({ category: 'PRIVATE', method: 'PRIVATE', route: '/PRIVATE', phase: 'PRIVATE' })
  result = coverageDiagnostics(f.root)
  assert.deepEqual(result.collectors.browser.harnesses[0].diagnostic.fixture, { category: 'OTHER', method: 'UNKNOWN', route: 'UNKNOWN', phase: 'UNKNOWN' })
  assert.equal(result.status, 'failed')
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/)
})

function tlsFixture(t) {
  const f = fixture(t)
  f.write({ status: 'failed', failures: ['NODE_TESTS_FAILED', 'TLS_LABORATORY_NOT_VERIFIED', 'PYTHON_COVERAGE_NOT_VERIFIED'],
    collectors: { node: { exitCode: 1, tlsLaboratoryVerified: false, pythonCoverageVerified: false } } })
  return { ...f, file: join(f.root, 'coverage/tls-lab.json'), facts: () => coverageDiagnostics(f.root).tlsLaboratory }
}
test('TLS failure exposes only known stage and proof metadata without following private paths', t => {
  const f = tlsFixture(t), secret = 'diagnostic-secret-must-stay-private'
  writeFileSync(f.file, JSON.stringify({ schemaVersion: 1, passed: false, isolated: true, cleanupVerified: true,
    checks: ['health', 'live', 'live', secret], failure: 'LAB_EXECUTION_FAILED', runId: secret, credentials: secret,
    diagnostic: { stage: 'LIVE', code: 1, timedOut: false, overflow: false, path: '/unreadable/' + secret,
      stdout: secret, stderr: secret, message: secret, stack: secret } }))
  const result = coverageDiagnostics(f.root)
  assert.deepEqual(result.tlsLaboratory, { readState: 'parsed', checks: ['live', 'health'],
    passed: false, isolated: true, cleanupVerified: true, failure: 'LAB_EXECUTION_FAILED',
    diagnostic: { stage: 'LIVE', code: 1, timedOut: false, overflow: false } })
  assert.equal(result.status, 'failed')
  assert.equal(result.collectors.node.exitCode, 1)
  assert.equal(result.collectors.node.tlsLaboratoryVerified, false)
  assert.equal(result.collectors.node.pythonCoverageVerified, false)
  assert.deepEqual(result.failures, ['NODE_TESTS_FAILED', 'TLS_LABORATORY_NOT_VERIFIED', 'PYTHON_COVERAGE_NOT_VERIFIED'])
  assert.equal(JSON.stringify(result).includes(secret), false)
})
test('TLS diagnostic is optional and never makes a failed collector pass', t => {
  const f = tlsFixture(t)
  writeFileSync(f.file, JSON.stringify({ schemaVersion: 1, passed: true, cleanupVerified: true,
    checks: ['watchdog', 'soak', 'health', 'live'] }))
  const result = coverageDiagnostics(f.root)
  assert.deepEqual(result.tlsLaboratory.checks, ['live', 'health', 'soak', 'watchdog'])
  assert.equal(result.tlsLaboratory.passed, true)
  assert.equal(result.status, 'failed')
  assert.equal(result.collectors.node.tlsLaboratoryVerified, false)
  assert.equal(result.collectors.node.exitCode, 1)
  f.write({ status: 'passed', failures: [], collectors: { node: { exitCode: 0, tlsLaboratoryVerified: true } } })
  assert.equal(coverageDiagnostics(f.root).tlsLaboratory, undefined)
})
test('TLS metadata rejects coerced values, arbitrary stages and non-object diagnostics', t => {
  const f = tlsFixture(t), secret = 'arbitrary-private-value'
  for (const code of [null, -1, 256, 1.5, '1']) {
    writeFileSync(f.file, JSON.stringify({ schemaVersion: 1, passed: 'true', isolated: 1, cleanupVerified: {},
      checks: secret, failure: secret, diagnostic: { stage: secret, code, timedOut: 'false', overflow: 0, path: secret } }))
    assert.deepEqual(f.facts(), { readState: 'parsed', checks: [], failure: 'UNKNOWN', diagnostic: { stage: 'UNKNOWN' } })
  }
  for (const diagnostic of [null, [], secret, 3]) {
    writeFileSync(f.file, JSON.stringify({ schemaVersion: 1, diagnostic }))
    assert.deepEqual(f.facts(), { readState: 'parsed', checks: [] })
  }
  for (const code of [0, 255]) {
    writeFileSync(f.file, JSON.stringify({ schemaVersion: 1, diagnostic: { stage: 'PYTHON_COVERAGE', code, timedOut: true, overflow: true } }))
    assert.deepEqual(f.facts().diagnostic, { stage: 'PYTHON_COVERAGE', code, timedOut: true, overflow: true })
  }
})
test('TLS missing, malformed and wrong-schema reports have fixed read states', t => {
  const f = tlsFixture(t)
  assert.deepEqual(f.facts(), { readState: 'missing' })
  for (const body of ['', '{PRIVATE', 'null', '[]', '1', '"PRIVATE"', '{"schemaVersion":"1"}', '{"schemaVersion":2}']) {
    writeFileSync(f.file, body)
    assert.deepEqual(f.facts(), { readState: 'invalid' })
  }
})
test('TLS diagnostic refuses symlinks and directories and enforces the byte boundary', t => {
  const f = tlsFixture(t), target = join(f.root, 'private.json')
  writeFileSync(target, '{"schemaVersion":1,"failure":"PRIVATE"}')
  symlinkSync(target, f.file)
  assert.deepEqual(f.facts(), { readState: 'not_regular' })
  rmSync(f.file); mkdirSync(f.file)
  assert.deepEqual(f.facts(), { readState: 'not_regular' })
  rmSync(f.file, { recursive: true })
  const body = '{"schemaVersion":1}'
  writeFileSync(f.file, body + ' '.repeat(65536 - Buffer.byteLength(body)))
  assert.deepEqual(f.facts(), { readState: 'parsed', checks: [] })
  writeFileSync(f.file, body + ' '.repeat(65537 - Buffer.byteLength(body)))
  assert.deepEqual(f.facts(), { readState: 'too_large' })
})
test('Python proof failure also carries safe TLS metadata without changing its verdict', t => {
  const f = tlsFixture(t)
  f.write({ status: 'failed', failures: ['PYTHON_COVERAGE_NOT_VERIFIED'],
    collectors: { node: { exitCode: 1, tlsLaboratoryVerified: false, pythonCoverageVerified: false } } })
  writeFileSync(f.file, JSON.stringify({ schemaVersion: 1, checks: ['live', 'health', 'soak', 'watchdog'],
    cleanupVerified: false, failure: 'PRIVATE_DIRECTORY_CLEANUP_FAILED',
    diagnostic: { stage: 'PYTHON_CONTRACTS', code: 2 } }))
  const result = coverageDiagnostics(f.root)
  assert.equal(result.tlsLaboratory.failure, 'PRIVATE_DIRECTORY_CLEANUP_FAILED')
  assert.equal(result.tlsLaboratory.cleanupVerified, false)
  assert.deepEqual(result.tlsLaboratory.diagnostic, { stage: 'PYTHON_CONTRACTS', code: 2 })
  assert.deepEqual(result.failures, ['PYTHON_COVERAGE_NOT_VERIFIED'])
})

test('keyboard diagnostic survives CI only for terminal and never exports free fields', t => {
  const f = fixture(t)
  const keyboard = { phase: 'collapse', focus: 'folder', target: 'folder', aria: 'expanded', nodeReplaced: false, keydown: 2, keyup: 2, click: 1, repeat: 0, prevented: 1 }
  const diagnostic = { category: 'TIMEOUT', line: 658, column: 14, keyboard: { ...keyboard, html: 'SECRET', text: 'SECRET' } }
  const write = value => f.write({ status: 'failed', failures: ['BROWSER_TESTS_FAILED'], collectors: { browser: { status: 'failed', harnesses: ['terminal', 'vault-adoption'].map(name => ({ name, exitCode: 1, diagnostic: value })) } } })
  write(diagnostic)
  const output = coverageDiagnostics(f.root)
  assert.deepEqual(output.collectors.browser.harnesses.find(x => x.name === 'terminal').diagnostic.keyboard, keyboard)
  assert.equal(output.collectors.browser.harnesses.find(x => x.name === 'vault-adoption').diagnostic.keyboard, undefined)
  assert.equal(output.status, 'failed')
  assert.doesNotMatch(JSON.stringify(output), /SECRET|html/)
  write({ ...diagnostic, keyboard: { ...keyboard, keydown: 99 } })
  assert.equal(coverageDiagnostics(f.root).collectors.browser.harnesses[0].diagnostic.keyboard, undefined)
})


test('TLS soak marker survives report and CI resanitization without free fields', async t => {
  const { createSoakDiagnostics, parseSoakDiagnostic } = await import('../network-access/soak-diagnostics.mjs')
  const output = [], observer = createSoakDiagnostics({ emit: line => output.push(line) })
  const original = new Error('private-secret')
  assert.throws(() => observer.check(() => { throw original }, { reason: 'HEALTHY_REQUEST', phase: 'baseline', errorType: 'EOFError' }), error => error === original)
  observer.report({ counters: { requests: 2 }, eventLoopMaxMs: 12 })
  const soak = parseSoakDiagnostic(output[0])
  const f = fixture(t)
  f.write({ status: 'failed', failures: ['NODE_TESTS_FAILED', 'TLS_LABORATORY_NOT_VERIFIED'] })
  const report = { schemaVersion: 1, passed: false, checks: [], cleanupVerified: true,
    diagnostic: { stage: 'LIVE', code: 1, timedOut: false, overflow: false, soak: { ...soak, secret: 'private-secret' }, path: '/private-secret' } }
  writeFileSync(join(f.root, 'coverage/tls-lab.json'), JSON.stringify(report))
  const result = coverageDiagnostics(f.root)
  assert.deepEqual(result.tlsLaboratory.diagnostic.soak, soak)
  assert.equal(result.status, 'failed')
  assert.equal(JSON.stringify(result).includes('private-secret'), false)
  report.diagnostic.stage = 'HEALTH'
  writeFileSync(join(f.root, 'coverage/tls-lab.json'), JSON.stringify(report))
  assert.equal(coverageDiagnostics(f.root).tlsLaboratory.diagnostic.soak, undefined)
})
