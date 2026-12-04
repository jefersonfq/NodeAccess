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
