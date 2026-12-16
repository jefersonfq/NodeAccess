import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { runTlsLab } from './tls-lab.mjs'
import path from 'node:path'
import { writeFileSync, mkdirSync } from 'node:fs'
import { runFullstackLab } from './fullstack-lab.mjs'

// The coverage collector explicitly enables this real laboratory. Ordinary unit
// invocations never provision containers. Independent run IDs/networks avoid
// collisions with the network-access laboratory executed by the same collector.
test('real RADIUS laboratory exercises source workers under V8 coverage', {
  // Includes fresh TypeScript/Vite builds, runtime-image provisioning and both
  // real laboratories. The former 15-minute budget expired after successful
  // browser/TLS checks; keep all assertions and bound the complete work to 30m.
  skip: process.env.NODEACCESS_RADIUS_COVERAGE !== 'true', timeout: 1_800_000,
}, async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const environment = { ...process.env, NODEACCESS_RADIUS_TLS_LAB: 'true', VITE_APP_VERSION: 'dev-radius-coverage' }
  for (const key of ['NODE_OPTIONS', 'NODEACCESS_NATIVE_TS_PROVENANCE', 'NODE_V8_COVERAGE', 'SONAR_TOKEN', 'SONAR_REVIEW_TOKEN']) delete environment[key]
  const buildLogs = path.join(root, '.tmp/radius-coverage-build')
  mkdirSync(buildLogs, { recursive: true, mode: 0o700 })
  const builds = [
    ['shared', root, ['node_modules/typescript/bin/tsc', '-p', 'packages/shared/tsconfig.json']],
    ['backend', root, ['node_modules/typescript/bin/tsc', '-p', 'apps/backend/tsconfig.json']],
    ['frontend-types', root, ['node_modules/vue-tsc/bin/vue-tsc.js', '--noEmit', '-p', 'apps/frontend/tsconfig.json']],
    ['frontend', path.join(root, 'apps/frontend'), [path.join(root, 'node_modules/vite/bin/vite.js'), 'build']],
  ]
  for (const [name, cwd, args] of builds) {
    try { const output = execFileSync(process.execPath, args, { cwd, env: environment, timeout: 600000, maxBuffer: 2097152, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); writeFileSync(path.join(buildLogs, name + '.log'), output, { mode: 0o600 }) }
    catch { throw new Error('RADIUS_COVERAGE_BUILD_FAILED_' + name) }
  }
  const report = await runFullstackLab({ enabled: true, browser: true, resilience: true })
  const reportDirectory = path.join(root, '.tmp/radius-fullstack')
  mkdirSync(reportDirectory, { recursive: true, mode: 0o700 })
  writeFileSync(path.join(reportDirectory, report.runId + '.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 })
  assert.equal(report.passed, true, report.failure ?? 'RADIUS laboratory failed')
  assert.equal(report.cleanupVerified, true)
  assert.equal(report.phaseSelection, 'all')
  assert.deepEqual(report.browserChecks.map(item => item.phase), ['normal', 'outage', 'admin', 'resilience'])
  assert.ok(report.browserChecks.every(item => item.passed))
  console.log(JSON.stringify({ runId: report.runId, passed: report.passed, cleanupVerified: report.cleanupVerified }))
  // The compiler output is executed under its actual dist URL, never reassigned
  // to TypeScript. The injected runner itself retains its real tools/radius URL.
  const { RadiusResilientClient } = await import(pathToFileURL(path.join(root, 'apps/backend/dist/modules/auth/radius-resilient-client.js')).href)
  const tls = await runTlsLab({ RadiusClient: RadiusResilientClient, environment })
  assert.equal(tls.passed, true); assert.equal(tls.cleanupVerified, true)
  assert.equal(tls.tlsChecks.length, 5)

})

test('invalid opt-in and phases fail before provisioning', async () => {
  await assert.rejects(runFullstackLab(), /OPT_IN_REQUIRED/)
  await assert.rejects(runFullstackLab({ enabled: true, phase: 'invalid' }), /PHASE_INVALID/)
})

test('TLS library import requires an explicit client and opt-in before provisioning', async () => {
  await assert.rejects(runTlsLab(), /CLIENT_REQUIRED/)
  await assert.rejects(runTlsLab({ RadiusClient: class {}, environment: {} }), /OPT_IN_REQUIRED/)
})
