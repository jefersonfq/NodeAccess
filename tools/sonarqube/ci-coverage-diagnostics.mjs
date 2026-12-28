import { lstatSync, readFileSync, openSync, closeSync, fstatSync, readSync, constants } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { sanitizeSoakDiagnostic } from '../network-access/soak-diagnostics.mjs'
import { sanitizeNodeDiagnostic } from '../coverage/node-diagnostics.mjs'
import { nodeTestFiles } from '../coverage/inventory.mjs'
import { vitestDiagnostics } from './vitest-diagnostics.mjs'
const { sanitizeFlowFailure } = createRequire(import.meta.url)('../frontend/sonar-flow-diagnostics.cjs')

const { sanitizeHarnessDiagnostic } = createRequire(import.meta.url)('../coverage/harness-diagnostics.cjs')

const failures = new Set([
  'VITEST_TESTS_FAILED', 'NODE_TESTS_FAILED', 'BROWSER_TESTS_FAILED', 'ENVIRONMENT_PREFLIGHT_FAILED',
  'BROWSER_RESULT_NOT_VERIFIED', 'VITEST_RESULT_NOT_VERIFIED', 'COVERAGE_PIPELINE_FAILED',
  'SOURCE_CHANGED_DURING_COVERAGE', 'LEGACY_SOURCE_SET_INCOMPLETE',
  'TLS_LABORATORY_NOT_VERIFIED', 'PYTHON_COVERAGE_NOT_VERIFIED',
  'LEGACY_LINES_BELOW_70', 'LEGACY_FUNCTIONS_BELOW_70', 'LEGACY_BRANCHES_BELOW_60',
  'SOURCE_COVERAGE_INCOMPLETE', 'UNEXPECTED_SOURCE_COVERAGE', 'NEW_COVERAGE_BELOW_80_OR_INCOMPLETE',
])
const preflightFailures = new Set([
  'PREFLIGHT_NODE', 'PREFLIGHT_GIT', 'PREFLIGHT_OPENSSL', 'PREFLIGHT_STORAGE',
  'PREFLIGHT_LOOPBACK', 'PREFLIGHT_CHROMIUM', 'PREFLIGHT_CLEANUP',
])
function preflightDiagnostics(source) {
  const codes = Array.isArray(source?.failures) ? source.failures.map(item => item?.code) : []
  return {
    status: ['passed', 'failed'].includes(source?.status) ? source.status : 'unknown',
    failures: [...new Set(codes.filter(code => preflightFailures.has(code)))],
    hasUnrecognizedFailures: codes.some(code => !preflightFailures.has(code)),
  }
}
function artifact(file) {
  try {
    const stat = lstatSync(file)
    if (!stat.isFile()) return 'not_regular'
    return stat.size ? 'present' : 'empty'
  } catch (error) { return error.code === 'ENOENT' ? 'missing' : 'unreadable' }
}

const tlsStages = new Set(['MYSQL_START', 'REDIS_START', 'MYSQL_PORT', 'REDIS_PORT', 'MIGRATIONS',
  'SHARED_BUILD', 'BACKEND_BUILD', 'LIVE', 'HEALTH', 'WATCHDOG', 'PYTHON_CONTRACTS', 'PYTHON_COVERAGE',
  'CLEANUP_INSPECT', 'CLEANUP_REMOVE'])
const tlsChecks = ['live', 'health', 'soak', 'watchdog']
const tlsFailures = new Set(['LAB_EXECUTION_FAILED', 'OWNED_CONTAINER_CLEANUP_FAILED', 'PRIVATE_DIRECTORY_CLEANUP_FAILED'])
function tlsReportFacts(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source) || source.schemaVersion !== 1) return { readState: 'invalid' }
  const safe = { readState: 'parsed', checks: tlsChecks.filter(check => Array.isArray(source.checks) && source.checks.includes(check)) }
  for (const key of ['passed', 'isolated', 'cleanupVerified']) {
    if (typeof source[key] === 'boolean') safe[key] = source[key]
  }
  if (source.failure != null) safe.failure = tlsFailures.has(source.failure) ? source.failure : 'UNKNOWN'
  const diagnostic = source.diagnostic
  if (diagnostic && typeof diagnostic === 'object' && !Array.isArray(diagnostic)) {
    safe.diagnostic = tlsStageFacts(diagnostic)
  }
  return safe
}
function tlsStageFacts(source) {
  const safe = { stage: tlsStages.has(source.stage) ? source.stage : 'UNKNOWN' }
  if (source.stage === 'LIVE') {
    const soak = sanitizeSoakDiagnostic(source.soak)
    if (soak) safe.soak = soak
  }
  if (Number.isSafeInteger(source.code) && source.code >= 0 && source.code <= 255) safe.code = source.code
  for (const key of ['timedOut', 'overflow']) {
    if (typeof source[key] === 'boolean') safe[key] = source[key]
  }
  return safe
}
// Diagnostic evidence only: never follow private subprocess paths or change any gate result.
function tlsLaboratoryDiagnostics(directory) {
  let fd
  try {
    fd = openSync(join(directory, 'tls-lab.json'), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const stat = fstatSync(fd)
    if (!stat.isFile()) return { readState: 'not_regular' }
    if (stat.size > 65536) return { readState: 'too_large' }
    const buffer = Buffer.alloc(65537)
    const size = readSync(fd, buffer, 0, buffer.length, 0)
    if (size > 65536) return { readState: 'too_large' }
    return tlsReportFacts(JSON.parse(buffer.toString('utf8', 0, size)))
  } catch (error) {
    if (error.code === 'ENOENT') return { readState: 'missing' }
    if (error.code === 'ELOOP') return { readState: 'not_regular' }
    return { readState: error instanceof SyntaxError ? 'invalid' : 'unreadable' }
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

// Exact harness names allowed in the sanitized CI summary; must match tools/coverage/browser.mjs (tested).
export const BROWSER_HARNESSES = Object.freeze(['frontend', 'table', 'terminal', 'terminal-split', 'terminal-presence', 'platform', 'flows', 'sftp-transfers', 'forwardings', 'forwarding-lifecycle', 'oidc-admin', 'jira-integration', 'sftp-manager', 'ha', 'audit-input', 'tacacs-tls', 'security-center', 'connected-devices', 'hosts-cards', 'visual-standard', 'workspace-screens', 'workspace-resilience', 'workspace-actions', 'page-layout', 'page-layout-other',
  'highlight-budget', 'vault-extension', 'vault-sites', 'vault-adoption', 'vault-site-assistance', 'vault-site-terminal', 'vault-sites-volume', 'vault-site-assistance-dom'])
function errorCategory(message) {
  if (typeof message !== 'string') return 'UNCLASSIFIED'
  if (message.startsWith('ENOENT:')) return 'FILE_MISSING'
  if (message.startsWith('EACCES:') || message.startsWith('EPERM:')) return 'FILE_ACCESS_DENIED'
  if (message === 'Chromium coverage was not produced') return 'BROWSER_COVERAGE_MISSING'
  if (message === 'Chromium capture provenance invalid') return 'BROWSER_PROVENANCE_INVALID'
  const browserErrors = new Map([
    ['Browser fixture dependencies did not become ready', 'BROWSER_DEPENDENCIES_NOT_READY'],
    ['Browser fixture must bind loopback', 'BROWSER_BIND_NOT_LOOPBACK'],
    ['Browser fixture cleanup failed', 'BROWSER_CLEANUP_FAILED'],
  ])
  if (message.startsWith('Browser coverage harness failed: ') && BROWSER_HARNESSES.includes(message.slice('Browser coverage harness failed: '.length))) return 'BROWSER_HARNESS_FAILED'
  return browserErrors.get(message) ?? 'UNCLASSIFIED'
}
function browserDiagnostics(source) {
  const safe = { errorCategory: errorCategory(source.error), harnesses: [] }
  if (['setup', 'listen', 'readiness', 'harness', 'complete', 'cleanup'].includes(source.phase)) safe.phase = source.phase
  const runs = Array.isArray(source.harnesses) ? source.harnesses : []
  for (const name of BROWSER_HARNESSES) {
    const run = runs.find(item => item?.name === name)
    if (!run) continue
    const entry = harnessDiagnostics(name, run)
    safe.harnesses.push(entry)
  }
  return safe
}
function harnessDiagnostics(name, run) {
  const entry = { name }
  if (Number.isSafeInteger(run.exitCode) && run.exitCode >= 0 && run.exitCode <= 255) entry.exitCode = run.exitCode
  if (['node-only', 'node-and-browser'].includes(run.coverageMode)) entry.coverageMode = run.coverageMode
  if (typeof run.timedOut === 'boolean') entry.timedOut = run.timedOut
  const failure = name === 'flows' ? sanitizeFlowFailure(run.failure) : undefined
  if (failure) entry.failure = failure
  const diagnostic = sanitizeHarnessDiagnostic(run.diagnostic, name === 'terminal' ? 'terminal-experience-playwright.cjs' : undefined)
  if (diagnostic) entry.diagnostic = diagnostic
  return entry
}
function collectorDiagnostics(collector) {
  const safe = {}
  for (const key of ['exitCode', 'testFiles', 'passed', 'failed', 'skipped']) {
    const value = collector[key]
    if (Number.isSafeInteger(value) && value >= 0 && (key !== 'exitCode' || value <= 255)) safe[key] = value
  }
  for (const key of ['tlsLaboratoryVerified', 'pythonCoverageVerified']) {
    if (typeof collector[key] === 'boolean') safe[key] = collector[key]
  }
  if (['passed', 'failed'].includes(collector.status)) safe.status = collector.status
  return safe
}
// The collector summary is private/untrusted. Never spread it into a CI artifact.
export function coverageDiagnostics(root) {
  const directory = join(root, 'coverage'), file = join(directory, 'summary.json')
  const result = { artifacts: { lcov: artifact(join(directory, 'lcov.info')), summary: artifact(file) } }
  if (result.artifacts.summary !== 'present') return result
  try {
    if (lstatSync(file).size > 2 * 1024 * 1024) return { ...result, summaryRead: 'too_large' }
    const source = JSON.parse(readFileSync(file, 'utf8'))
    result.summaryRead = 'parsed'
    result.status = ['passed', 'failed'].includes(source?.status) ? source.status : 'unknown'
    result.failures = Array.isArray(source?.failures)
      ? [...new Set(source.failures.filter(code => failures.has(code)))] : []
    result.hasUnrecognizedFailures = Array.isArray(source?.failures) && source.failures.some(code => !failures.has(code))
    result.collectors = {}
    for (const name of ['vitest', 'node', 'browser']) {
      const collector = source?.collectors?.[name]
      if (!collector || typeof collector !== 'object') continue
      result.collectors[name] = { ...collectorDiagnostics(collector), ...(name === 'browser' ? browserDiagnostics(collector) : {}) }
      if (name === 'node' && collector.diagnostic) {
        let files = []
        try { files = nodeTestFiles(root) } catch { /* No repository metadata means no path disclosure. */ }
        result.collectors.node.diagnostic = sanitizeNodeDiagnostic(collector.diagnostic, files)
      }
    }
    if (result.failures.includes('VITEST_TESTS_FAILED') || result.collectors.vitest?.failed > 0) result.vitest = vitestDiagnostics(root)
    if (result.failures.includes('TLS_LABORATORY_NOT_VERIFIED') || result.failures.includes('PYTHON_COVERAGE_NOT_VERIFIED')) {
      result.tlsLaboratory = tlsLaboratoryDiagnostics(directory)
    }
    if (source?.preflight !== undefined) result.preflight = preflightDiagnostics(source.preflight)
    if (source?.error !== undefined) result.errorCategory = errorCategory(source.error)
  } catch { result.summaryRead = 'invalid' }
  return result
}
