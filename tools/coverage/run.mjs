import { mkdirSync, readFileSync, writeFileSync, writeSync, rmSync, openSync, closeSync, existsSync, lstatSync, realpathSync, chmodSync, constants } from 'node:fs'
import { resolve, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync, execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import libCoverage from 'istanbul-lib-coverage'
import libReport from 'istanbul-lib-report'
import reports from 'istanbul-reports'
import { readNodeDiagnostic } from './node-diagnostics.mjs'
import { sourceInventory, sourceFingerprint, nodeTestFiles } from './inventory.mjs'
import { nodeCoverageMap, normalizeBranchCounts, nativeTypeScriptProvenance } from './node-map.mjs'
import { summarizeCoverage, mergeCollectorMaps } from './summary.mjs'
import { browserCoverageRecords, overlayBrowserCoverage } from './browser-map.mjs'
import { requiredBrowserHarnesses } from './browser.mjs'
import { runEnvironmentPreflight } from './preflight.mjs'
import { diffCoverage } from './lcov.mjs'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export function argumentsForCoverage(args) {
  if (!args.length) return {}
  if (args.length !== 2 || args[0] !== '--base' || !/^[a-f0-9]{7,40}$/i.test(args[1])) throw new Error('Usage: npm run test:coverage -- --base <commit SHA>')
  return { base: args[1] }
}
export function executeCoverageCommand(root, args, env, logfile, timeoutMs = 20 * 60_000) {
  const fd = openSync(logfile, 'w', 0o600)
  try {
    const startedAt = Date.now()
    const result = spawnSync(process.execPath, args, { cwd: root, env, stdio: ['ignore', fd, fd], timeout: timeoutMs })
    // Record only process metadata, never argv, environment or raw error messages.
    writeSync(fd, '\n' + JSON.stringify({ collectorProcess: {
      status: result.status, signal: result.signal,
      errorCode: result.error ? (/^[A-Z][A-Z0-9_]{0,39}$/.test(result.error.code ?? '') ? result.error.code : 'UNKNOWN') : null,
      durationMs: Date.now() - startedAt,
    } }) + '\n')
    return result.status ?? 1
  } finally { closeSync(fd) }
}
function verifiedPythonCoverage(root, output, proof) {
  try {
    const file = join(output, 'python.xml'), stat = lstatSync(file)
    if (!stat.isFile() || stat.isSymbolicLink()) return false
    return proof?.sourceSha256 === createHash('sha256').update(readFileSync(join(root, 'tools/network-access/tacacs-client.py'))).digest('hex')
      && proof.helperSourceSha256 === createHash('sha256').update(readFileSync(join(root, 'tools/network-access/tls-python-coverage.py'))).digest('hex')
      && proof.reportSha256 === createHash('sha256').update(readFileSync(file)).digest('hex')
      && Number.isSafeInteger(proof.totalLines) && proof.totalLines > 0
      && Number.isSafeInteger(proof.executedLines) && proof.executedLines > 0 && proof.executedLines <= proof.totalLines
  } catch { return false }
}
function recordPreflightFailure(root, result) {
  // A permission failure may prevent writing any report. Return safe stdout diagnostics regardless.
  let fd
  try {
    if (realpathSync(root) !== resolve(root)) return false
    const output = join(root, 'coverage')
    if (!existsSync(output)) mkdirSync(output, { mode: 0o700 })
    if (!lstatSync(output).isDirectory() || realpathSync(output) !== resolve(output)) return false
    fd = openSync(join(output, 'summary.json'), constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | constants.O_NOFOLLOW | constants.O_NONBLOCK, 0o600)
    writeFileSync(fd, JSON.stringify(result, null, 2) + '\n')
    return true
  } catch { return false } finally { if (fd !== undefined) closeSync(fd) }
}
export async function runCoverage({ root = projectRoot, base, execute = executeCoverageCommand, env = process.env, preflight = runEnvironmentPreflight } = {}) {
  const startedAt = new Date().toISOString(), coverageSession = randomUUID()
  const environment = await preflight({ root, env })
  if (environment.status !== 'passed') {
    const failed = { schemaVersion: 1, startedAt, finishedAt: new Date().toISOString(), status: 'failed', failures: ['ENVIRONMENT_PREFLIGHT_FAILED'], preflight: environment, collectors: {} }
    return { ...failed, reportWritten: recordPreflightFailure(root, failed) }
  }
  const files = sourceInventory(root), fingerprint = sourceFingerprint(root, files)
  const head = execFileSync('/usr/bin/git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  const output = join(root, 'coverage')
  if (realpathSync(root) !== resolve(root)) throw new Error('Unsafe coverage root')
  if (!existsSync(output)) mkdirSync(output, { mode: 0o700 })
  if (!lstatSync(output).isDirectory() || lstatSync(output).isSymbolicLink() || realpathSync(output) !== resolve(output)) throw new Error('Unsafe coverage output directory')
  chmodSync(output, 0o700)
  for (const name of ['vitest', 'node-v8', 'browser', 'vitest-tests.json', 'summary.json', 'coverage-final.json', 'lcov.info', 'tls-lab.json', 'python.xml', 'node-tests.json', 'node-test-input.json']) rmSync(join(output, name), { recursive: true, force: true })
  mkdirSync(join(output, 'node-v8'), { mode: 0o700 })
  const childEnv = { ...env }; delete childEnv.SONAR_TOKEN; delete childEnv.SONAR_REVIEW_TOKEN; delete childEnv.NODE_V8_COVERAGE
  // Native TS coverage is only meaningful with the built-in strip loader.
  delete childEnv.NODE_OPTIONS
  delete childEnv.NODEACCESS_NATIVE_TS_PROVENANCE
  delete childEnv.NODEACCESS_RADIUS_COVERAGE; delete childEnv.NODEACCESS_TLS_COVERAGE; delete childEnv.NODEACCESS_TLS_COVERAGE_RUN_ID; delete childEnv.NODEACCESS_TLS_COVERAGE_OUTPUT
  const result = { schemaVersion: 1, startedAt, coverageSession, head, requestedBase: base ?? null, sourceFingerprint: fingerprint,
    status: 'failed', failures: [], newCoverage: { status: 'not_requested' }, collectors: {} }
  try {
    result.preflight = environment
    const version = process.versions.node.split('.').map(Number)
    if (version[0] !== 24 || version[1] < 21) throw new Error('Coverage requires Node 24.21+')
    result.nativeTypeScript = await nativeTypeScriptProvenance(root, files)
    const nativeManifest = join(output, 'native-ts-provenance.json')
    writeFileSync(nativeManifest, JSON.stringify(result.nativeTypeScript), { mode: 0o600 })
    const nativeEnv = { ...childEnv, NODE_OPTIONS: `--import=${new URL('./native-ts-source.mjs', import.meta.url).href}`,
      NODEACCESS_NATIVE_TS_PROVENANCE: nativeManifest, NODE_V8_COVERAGE: join(output, 'node-v8') }
    if (base) result.resolvedBase = execFileSync('/usr/bin/git', ['rev-parse', '--verify', `${base}^{commit}`], { cwd: root, encoding: 'utf8' }).trim()
    const vitestExit = execute(root, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', '--coverage', '--reporter=json', '--outputFile=coverage/vitest-tests.json'],
      { ...childEnv, NODEACCESS_COVERAGE_COLLECT: '1', NODEACCESS_COVERAGE_SESSION: coverageSession, RUN_TUNNEL_REAL: 'true' }, join(output, 'vitest.log'))
    result.collectors.vitest = { exitCode: vitestExit }
    if (vitestExit !== 0) result.failures.push('VITEST_TESTS_FAILED')
    const nodeTests = nodeTestFiles(root)
    if (!nodeTests.length) throw new Error('No Node test suites discovered')
    if (!nodeTests.includes('tools/network-access/tls-lab.test.mjs')) throw new Error('Required TLS laboratory test missing')
    if (!nodeTests.includes('tools/radius/fullstack-lab.test.mjs')) throw new Error('Required RADIUS laboratory test missing')
    const labRunId = randomUUID(), labOutput = join(output, 'tls-lab.json')
    writeFileSync(join(output, 'node-test-input.json'), JSON.stringify({ runId: coverageSession, files: nodeTests }), { mode: 0o600 })
    const nodeExit = execute(root, ['--test', '--test-concurrency=2', '--test-reporter=spec', '--test-reporter-destination=stdout',
      '--test-reporter=' + join(root, 'tools/coverage/node-reporter.mjs'), '--test-reporter-destination=' + join(output, 'node-tests.json'), ...nodeTests],
      { ...nativeEnv, NODEACCESS_TLS_COVERAGE: 'true', NODEACCESS_RADIUS_COVERAGE: 'true',
        NODEACCESS_TLS_COVERAGE_RUN_ID: labRunId, NODEACCESS_TLS_COVERAGE_OUTPUT: labOutput }, join(output, 'node.log'))
    const nodeDiagnostic = readNodeDiagnostic(root, coverageSession, nodeTests)
    result.collectors.node = { exitCode: nodeExit, testFiles: nodeTests.length, diagnostic: nodeDiagnostic }
    for (const key of ['passed', 'failed', 'skipped', 'cancelled']) if (nodeDiagnostic[key] !== undefined) result.collectors.node[key] = nodeDiagnostic[key]
    if (nodeExit !== 0) result.failures.push('NODE_TESTS_FAILED')
    let lab
    try { lab = JSON.parse(readFileSync(labOutput, 'utf8')) } catch { /* Missing or malformed proof cannot pass. */ }
    const labVerified = lab?.schemaVersion === 1 && lab.runId === labRunId && lab.passed === true && lab.isolated === true
      && lab.cleanupVerified === true && Array.isArray(lab.checks) && lab.checks.length === 4
      && ['live', 'health', 'soak', 'watchdog'].every(check => lab.checks.includes(check))
    result.collectors.node.tlsLaboratoryVerified = labVerified
    if (!labVerified) result.failures.push('TLS_LABORATORY_NOT_VERIFIED')
    result.collectors.node.pythonCoverageVerified = verifiedPythonCoverage(root, output, lab?.pythonCoverage)
    if (!result.collectors.node.pythonCoverageVerified) result.failures.push('PYTHON_COVERAGE_NOT_VERIFIED')
    const browserExit = execute(root, [join(root, 'tools/coverage/browser.mjs')],
      { ...nativeEnv, NODEACCESS_COVERAGE_SESSION: coverageSession }, join(output, 'browser.log'), 30 * 60_000)
    const browserReport = JSON.parse(readFileSync(join(output, 'browser/summary.json'), 'utf8'))
    result.collectors.browser = { exitCode: browserExit, ...browserReport }
    if (browserExit !== 0) result.failures.push('BROWSER_TESTS_FAILED')
    if (browserReport.coverageSession !== coverageSession || browserReport.status !== 'passed' || !Array.isArray(browserReport.harnesses)
      || browserReport.harnesses.length !== requiredBrowserHarnesses.length || !requiredBrowserHarnesses.map(([name]) => name).every(name => browserReport.harnesses.some(run => run.name === name && run.exitCode === 0 && run.timedOut === false))) {
      result.failures.push('BROWSER_RESULT_NOT_VERIFIED')
    }
    const vitestReport = JSON.parse(readFileSync(join(output, 'vitest-tests.json'), 'utf8'))
    if (vitestReport.success !== true || !Number.isSafeInteger(vitestReport.numPassedTests) || vitestReport.numPassedTests < 1) result.failures.push('VITEST_RESULT_NOT_VERIFIED')
    result.collectors.vitest.passed = vitestReport.numPassedTests
    result.collectors.vitest.failed = vitestReport.numFailedTests
    result.collectors.vitest.skipped = vitestReport.numPendingTests
    let map = libCoverage.createCoverageMap(JSON.parse(readFileSync(join(output, 'vitest/coverage-final.json'), 'utf8')))
    result.conversionAnomalies = []
    normalizeBranchCounts(map.files().map(file => map.fileCoverageFor(file)), root, result.conversionAnomalies, 'vitest')
    const nativeMap = await nodeCoverageMap({ root, directory: join(output, 'node-v8'), files, anomalies: result.conversionAnomalies, nativeTypeScript: result.nativeTypeScript })
    const merged = mergeCollectorMaps(map, nativeMap, root)
    map = merged.map
    result.collectorAuthority = merged.authority
    // JSON imports are data transformed by Vite, outside the executable source inventory.
    result.dataArtifacts = map.files().filter(file => file.endsWith('.json')).map(file => file.slice(root.length + 1))
    map.filter(file => !file.endsWith('.json'))
    if (sourceFingerprint(root, sourceInventory(root)) !== fingerprint) result.failures.push('SOURCE_CHANGED_DURING_COVERAGE')
    const browserRecords = await browserCoverageRecords({ root, directory: join(output, 'browser/chromium-v8'), files, fingerprint, capture: browserReport, anomalies: result.conversionAnomalies })
    result.browserCoverage = { ...browserRecords.evidence, overlay: overlayBrowserCoverage(map, browserRecords.coverages, root) }
    const metrics = summarizeCoverage(map, root, files)
    const { failures: metricFailures, ...measurements } = metrics
    Object.assign(result, measurements)
    result.failures.push(...metricFailures)
    if (sourceFingerprint(root, sourceInventory(root)) !== fingerprint) result.failures.push('SOURCE_CHANGED_DURING_COVERAGE')
    const context = libReport.createContext({ dir: output, coverageMap: map })
    for (const name of ['json', 'lcovonly']) reports.create(name, { projectRoot: root }).execute(context)
    if (base) {
      result.newCoverage = diffCoverage(root, base, undefined, readFileSync(join(output, 'lcov.info'), 'utf8'))
      if (result.newCoverage.status !== 'passed') result.failures.push('NEW_COVERAGE_BELOW_80_OR_INCOMPLETE')
    }
    if (!verifiedPythonCoverage(root, output, lab?.pythonCoverage) && !result.failures.includes('PYTHON_COVERAGE_NOT_VERIFIED')) result.failures.push('PYTHON_COVERAGE_NOT_VERIFIED')
    result.status = result.failures.length ? 'failed' : 'passed'
  } catch (error) {
    result.failures.push('COVERAGE_PIPELINE_FAILED')
    result.error = error instanceof Error ? error.message : 'Unknown coverage error'
  }
  result.finishedAt = new Date().toISOString()
  writeFileSync(join(output, 'summary.json'), JSON.stringify(result, null, 2) + '\n', { mode: 0o600 })
  return result
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await runCoverage(argumentsForCoverage(process.argv.slice(2)))
    console.log(JSON.stringify({ status: result.status, failures: result.failures, preflight: result.preflight, reportWritten: result.reportWritten, legacy: result.legacy,
      newCoverage: result.newCoverage, report: 'coverage/summary.json' }))
    process.exitCode = result.status === 'passed' ? 0 : 1
  } catch (error) { console.error(error instanceof Error ? error.message : 'Coverage failed'); process.exitCode = 1 }
}
