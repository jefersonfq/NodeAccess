import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { chromium } from 'playwright'
import { mkdtempSync, mkdirSync, existsSync, symlinkSync, chmodSync, writeFileSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { collectBrowserCoverage, executeBrowserHarness, waitForBrowserModules, requiredBrowserHarnesses, ensurePinnedImages } from './browser.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'na0090-browser-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}
function completeTerminalReport(env) {
  if (env.SFTP_TRANSFER_REPORT_DIR) writeFileSync(join(env.SFTP_TRANSFER_REPORT_DIR, 'report.json'), JSON.stringify({
    sessionDownloadBinary: true, sessionDownloadEmpty: true, sessionDownloadUnicode: true, sessionDownloadErrors: true, sessionDownloadOldCapability: true, sessionDownloadOwner: true, sessionDownloadContextCancel: true, sessionDownloadNoRestFallback: true, sessionDownloadProgressMobile: true,
    captureRunId: env.BROWSER_COVERAGE_RUN_ID, passed: true, savedDownloadBytes: true, emptyDownload: true, failedDownloadNoFile: true,
    localPaste: true, localDrop: true, editablePasteIgnored: true, remoteCopyPaste: true, internalFolderDrop: true,
    dragContainsOnlyOpaqueToken: true, crossHostRelayBytes: true, preflightReadOnly: true, conflict: true, writePermissionFailure: true, narrow: true, staleTenantStopsUpload: true, unsupportedPasteFallback: true, staleTenantStopsNativeDownload: true,
  }))

  if (env.REPORT_PATH?.includes('/terminal-presence/')) writeFileSync(env.REPORT_PATH, JSON.stringify({ ok: true, focusAndInputPreserved: true, recoverySilent: true, mobile: true }))
  if (env.REPORT_PATH?.includes('/terminal/')) writeFileSync(env.REPORT_PATH, JSON.stringify({ result: 'passed', snippets: { refreshedOnOpen: true, transientFailureRecovered: true }, resilience: { checked: true } }))
}
function completeTlsReport(env) {
  completeTerminalReport(env)
  if (env.RUN_TACACS_TLS_UX === 'true') writeFileSync(join(env.TACACS_TLS_UX_OUTPUT, 'report.json'), JSON.stringify({ passed: true, captureRunId: env.BROWSER_COVERAGE_RUN_ID, checks: Array.from({ length: 5 }, (_, index) => `Check ${index}`) }))
}
function fakeVite(options = {}) {
  let closed = false
  return { get closed() { return closed }, async create(config) {
    assert.equal(config.configFile, false)
    assert.match(config.cacheDir, /coverage\/browser\/vite-cache$/)
    assert.equal(config.server.host, '127.0.0.1'); assert.deepEqual(config.server.proxy, {})
    assert.deepEqual(config.server.cors, { origin: 'https://login.example.test' })
    const middleware = []
    config.plugins[1].configureServer({ middlewares: { use(fn) { middleware.push(fn) } } })
    const server = http.createServer((request, response) => middleware[0](request, response, () => response.end('export const fixture = true')))
    return {
      httpServer: options.badAddress ? { address: () => ({ address: '0.0.0.0', port: server.address().port }) } : server,
      listen: () => new Promise(resolve => server.listen(0, '127.0.0.1', resolve)),
      close: async () => {
        server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); closed = true
        if (options.closeFailure) throw new Error('fixture cleanup failed')
      },
    }
  } }
}
test('vault adoption and real terminal scenarios are mandatory coverage executions', () => {
  for (const script of ['sites-smoke.mjs', 'adoption-smoke.mjs', 'site-assistance-browser.mjs', 'site-terminal-real.mjs', 'sites-volume-smoke.cjs', 'site-assistance-dom-coverage.mjs']) {
    assert.equal(requiredBrowserHarnesses.filter(([, path]) => path === `tools/vault-extension/${script}`).length, 1)
  }
})
test('isolated browser orchestration uses loopback fixtures and private outputs without app/backend proxy', async t => {
  const root = fixture(t), vite = fakeVite(), runs = []
  mkdirSync(join(root, 'coverage/browser/chromium-v8'), { recursive: true })
  writeFileSync(join(root, 'coverage/browser/chromium-v8/stale.json'), 'previous run')
  const result = await collectBrowserCoverage({ root, env: { NODE_V8_COVERAGE: '/synthetic/raw', NODEACCESS_COVERAGE_SESSION: 'current-session', PLAYWRIGHT_EXECUTABLE_PATH: '/synthetic/chromium', SONAR_ASSIGNED: '/wrong/fixture', RUN_TACACS_TLS_UX: 'false', TACACS_TLS_UX_OUTPUT: '/wrong/tls', RUN_SITE_TERMINAL_REAL: 'inherited-untrusted', SONAR_TOKEN: 'synthetic-secret', SONAR_REVIEW_TOKEN: 'synthetic-read' }, create: vite.create,
    execute: async (_root, script, env, _log, timeoutMs) => {
      runs.push(script)
      const tls = script.endsWith('tls-ux.test.cjs')
      assert.equal(env.RUN_TACACS_TLS_UX, tls ? 'true' : undefined)
      assert.equal(env.TACACS_TLS_UX_OUTPUT, tls ? env.SONAR_REVIEW_OUTPUT : undefined)
      const terminalLab = script.endsWith('/site-terminal-real.mjs')
      assert.equal(env.RUN_SITE_TERMINAL_REAL, terminalLab ? 'true' : undefined)
      assert.equal(timeoutMs, terminalLab ? 600_000 : 120_000)
      assert.equal(env.NODEACCESS_COVERAGE_SESSION, 'current-session')
      completeTlsReport(env)
      assert.equal(existsSync(join(root, 'coverage/browser/chromium-v8/stale.json')), false)
      assert.equal(env.SONAR_TOKEN, undefined); assert.equal(env.SONAR_REVIEW_TOKEN, undefined)
      assert.equal(env.SONAR_ASSIGNED, join(root, 'docs/changes/2026/11/NA-0087-sonar-frontend/dispositions.json'))
      if ((script.startsWith('tools/vault-extension/') && !script.endsWith('/site-assistance-dom-coverage.mjs')) || ['sonar-frontend-review.cjs', 'table-review.cjs', 'terminal-highlight-budget.mjs'].some(name => script.endsWith('/' + name))) {
        assert.equal(env.BROWSER_COVERAGE_DIR, undefined)
        assert.equal(env.BROWSER_COVERAGE_RUN_ID, undefined)
      } else {
        assert.equal(env.BROWSER_COVERAGE_DIR, join(root, 'coverage/browser/chromium-v8'))
        assert.match(env.BROWSER_COVERAGE_RUN_ID, /^[a-f0-9-]{36}$/)
      }
      for (const key of ['ARTIFACTS_DIR', 'AUDIT_INPUT_OUTPUT', 'HIGHLIGHT_BUDGET_OUTPUT']) assert.equal(env[key], env.SONAR_REVIEW_OUTPUT)
      assert.equal(env.NODE_V8_COVERAGE, '/synthetic/raw'); assert.equal(env.CHROMIUM_PATH, '/synthetic/chromium')
      assert.ok(env.SONAR_REVIEW_OUTPUT.startsWith(join(root, 'coverage/browser/')))
      const html = await (await fetch(env.FRONTEND_BASE)).text()
      assert.match(html, /Isolated coverage fixture/); assert.doesNotMatch(html, /src\/main/)
      assert.equal((await fetch(env.FRONTEND_BASE + '/api/v1/user')).status, 404)
      return { exitCode: 0, timedOut: false }
    } })
  assert.equal(requiredBrowserHarnesses.length, 33)
  assert.equal(result.harnesses.at(-1).coverageMode, 'node-and-browser')
  assert.equal(result.status, 'passed'); assert.equal(result.phase, 'complete'); assert.equal(vite.closed, true)
  assert.deepEqual(runs, requiredBrowserHarnesses.map(([, script]) => script))
  assert.equal(runs.filter(script => script.endsWith('terminal-experience-playwright.cjs')).length, 1)
  assert.equal(JSON.parse(readFileSync(join(root, 'coverage/browser/summary.json'))).status, 'passed')
  assert.equal(statSync(join(root, 'coverage/browser')).mode & 0o777, 0o700)
})
for (const [name, options, outcome] of [
  ['harness nonzero', {}, { exitCode: 1, timedOut: false }],
  ['harness deadline', {}, { exitCode: 0, timedOut: true }],
  ['non-loopback server', { badAddress: true }, { exitCode: 0, timedOut: false }],
  ['cleanup failure', { closeFailure: true }, { exitCode: 0, timedOut: false }],
]) test(`browser phase fails closed and cleans server on ${name}`, async t => {
  const root = fixture(t), vite = fakeVite(options)
  const result = await collectBrowserCoverage({ root, env: {}, create: vite.create, execute: async (_root, _script, env) => { completeTlsReport(env); return outcome } })
  assert.equal(result.status, 'failed'); assert.equal(vite.closed, true)
  assert.equal(result.phase, options.closeFailure ? 'cleanup' : options.badAddress ? 'listen' : 'harness')
  assert.equal(JSON.parse(readFileSync(join(root, 'coverage/browser/summary.json'))).status, 'failed')
})
for (const failedHarness of ['sftp-transfers', 'vault-sites', 'vault-adoption', 'vault-site-assistance', 'vault-site-terminal', 'vault-sites-volume', 'vault-site-assistance-dom']) {
  for (const timedOut of [false, true]) test(`${failedHarness} cannot pass the collector on ${timedOut ? 'timeout' : 'nonzero exit'}`, async t => {
    const root = fixture(t), vite = fakeVite()
    const failedScript = requiredBrowserHarnesses.find(([name]) => name === failedHarness)[1]
    const result = await collectBrowserCoverage({ root, env: {}, create: vite.create,
      execute: async (_root, script, env) => {
        completeTlsReport(env)
        return script === failedScript ? { exitCode: timedOut ? 0 : 1, timedOut } : { exitCode: 0, timedOut: false }
      } })
    assert.equal(result.status, 'failed')
    assert.equal(result.harnesses.at(-1).name, failedHarness)
    assert.equal(result.harnesses.at(-1).timedOut, timedOut)
    assert.equal(vite.closed, true)
  })
}
test('browser setup errors remain explicit without claiming a harness ran', async t => {
  const root = fixture(t)
  const result = await collectBrowserCoverage({ root, create: () => { throw new Error('fixture setup unavailable') } })
  assert.equal(result.status, 'failed'); assert.equal(result.phase, 'setup'); assert.deepEqual(result.harnesses, []); assert.equal(result.error, 'fixture setup unavailable')
})
test('module readiness tolerates startup response then rejects an unavailable fixture within a deadline', async () => {
  let calls = 0
  await waitForBrowserModules('http://127.0.0.1:1', { fetcher: async () => new Response('fixture', { status: ++calls === 1 ? 503 : 200 }) })
  assert.equal(calls, 3)
  await assert.rejects(waitForBrowserModules('http://127.0.0.1:1', { timeoutMs: 1, fetcher: async () => { throw new Error('offline') } }), /did not become ready/)
})
test('real harness subprocesses retain logs, nonzero exits and forced termination', async t => {
  const root = fixture(t)
  writeFileSync(join(root, 'success.cjs'), "console.log('synthetic success')")
  const success = await executeBrowserHarness(root, 'success.cjs', process.env, join(root, 'success.log'))
  assert.deepEqual(success, { exitCode: 0, timedOut: false })
  assert.match(readFileSync(join(root, 'success.log'), 'utf8'), /synthetic success/)
  assert.equal(statSync(join(root, 'success.log')).mode & 0o777, 0o600)
  writeFileSync(join(root, 'failure.cjs'), 'process.exitCode = 7')
  assert.equal((await executeBrowserHarness(root, 'failure.cjs', process.env, join(root, 'failure.log'))).exitCode, 7)
  writeFileSync(join(root, 'blocked.cjs'), 'setInterval(() => {}, 1000)')
  const blocked = await executeBrowserHarness(root, 'blocked.cjs', process.env, join(root, 'blocked.log'), 50)
  assert.equal(blocked.timedOut, true); assert.notEqual(blocked.exitCode, 0)
  await assert.rejects(executeBrowserHarness(join(root, 'missing-cwd'), 'success.cjs', process.env, join(root, 'spawn-error.log')), /ENOENT/)
})

for (const parentResists of [false, true]) test(`timeout kills resistant descendant when parent ${parentResists ? 'also resists' : 'exits on SIGTERM'}`, { skip: process.platform !== 'linux', timeout: 12_000 }, async t => {
  const root = fixture(t), pidFile = join(root, 'descendant.pid')
  let descendant
  t.after(() => { if (descendant) { try { process.kill(descendant, 'SIGKILL') } catch { /* Already terminated. */ } } })
  writeFileSync(join(root, 'descendant.cjs'), "process.on('SIGTERM',()=>{});require('node:fs').writeFileSync(process.argv[2],String(process.pid));setInterval(()=>{},1000)")
  writeFileSync(join(root, 'parent.cjs'), `${parentResists ? "process.on('SIGTERM',()=>{});" : ''}require('node:child_process').spawn(process.execPath,[require('node:path').join(__dirname,'descendant.cjs'),process.argv[1].replace('parent.cjs','descendant.pid')],{stdio:'ignore'});setInterval(()=>{},1000)`)
  const started = performance.now()
  const result = await executeBrowserHarness(root, 'parent.cjs', process.env, join(root, 'timeout.log'), 1000)
  descendant = Number(readFileSync(pidFile, 'utf8'))
  assert.ok(Number.isSafeInteger(descendant) && descendant > 1)
  assert.equal(result.timedOut, true); assert.notEqual(result.exitCode, 0)
  assert.ok(performance.now() - started < 9000, 'termination must remain bounded')
  // A reparented zombie is terminated and awaits the host init reaper; it cannot execute work.
  const isRunning = () => {
    try { const stat = readFileSync(`/proc/${descendant}/stat`, 'utf8'); return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[0] !== 'Z' }
    catch (error) { if (error.code === 'ENOENT') return false; throw error }
  }
  const deadline = performance.now() + 500
  while (isRunning() && performance.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(isRunning(), false, 'resistant descendant must not survive the harness timeout')
})

test('normal parent exit does not signal its descendant group', { skip: process.platform !== 'linux', timeout: 5000 }, async t => {
  const root = fixture(t), pidFile = join(root, 'normal.pid')
  let descendant
  t.after(() => { if (descendant) { try { process.kill(descendant, 'SIGKILL') } catch { /* Already terminated. */ } } })
  writeFileSync(join(root, 'normal-child.cjs'), "require('node:fs').writeFileSync(process.argv[2],String(process.pid));setInterval(()=>{},1000)")
  writeFileSync(join(root, 'normal-parent.cjs'), "const child=require('node:child_process').spawn(process.execPath,[require('node:path').join(__dirname,'normal-child.cjs'),require('node:path').join(__dirname,'normal.pid')],{stdio:'ignore'});child.unref()")
  const result = await executeBrowserHarness(root, 'normal-parent.cjs', process.env, join(root, 'normal.log'), 2000)
  const deadline = performance.now() + 1000
  while (performance.now() < deadline) {
    try { descendant = Number(readFileSync(pidFile, 'utf8')); break }
    catch (error) { if (error.code !== 'ENOENT') throw error; await new Promise(resolve => setTimeout(resolve, 10)) }
  }
  assert.ok(Number.isSafeInteger(descendant) && descendant > 1)
  assert.deepEqual(result, { exitCode: 0, timedOut: false })
  assert.doesNotThrow(() => process.kill(descendant, 0))
})


for (const segment of ['coverage', 'coverage/browser']) test(`refuses symlinked ${segment} before chmod or removal outside the checkout`, async t => {
  const root = fixture(t), outside = fixture(t)
  chmodSync(outside, 0o755)
  mkdirSync(join(outside, 'chromium-v8')); writeFileSync(join(outside, 'chromium-v8/preserve'), 'unchanged')
  if (segment.includes('/')) mkdirSync(join(root, 'coverage'))
  symlinkSync(outside, join(root, segment), 'dir')
  await assert.rejects(collectBrowserCoverage({ root, create: () => { throw new Error('must not start Vite') } }), /Unsafe/)
  assert.equal(statSync(outside).mode & 0o777, 0o755)
  assert.equal(readFileSync(join(outside, 'chromium-v8/preserve'), 'utf8'), 'unchanged')
  if (segment === 'coverage') assert.equal(existsSync(join(outside, 'browser')), false)
})

for (const override of [undefined, '', '/explicit/chromium']) test(`all nine children share ${override ? 'explicit' : 'managed'} Chromium without a system fallback`, async t => {
  const root = fixture(t), vite = fakeVite(), paths = []
  const expected = override || chromium.executablePath()
  const result = await collectBrowserCoverage({ root, env: { PLAYWRIGHT_EXECUTABLE_PATH: override, CHROMIUM_PATH: '/conflicting/system-browser' }, create: vite.create,
    execute: async (_root, _script, env) => {
      assert.equal(env.PLAYWRIGHT_EXECUTABLE_PATH, expected)
      assert.equal(env.CHROMIUM_PATH, expected)
      paths.push(expected)
      completeTlsReport(env)
      return { exitCode: 0, timedOut: false }
    } })
  assert.equal(result.status, 'passed', result.error)
  assert.equal(paths.length, requiredBrowserHarnesses.length); assert.equal(vite.closed, true)
})

test('missing explicit browser stays explicit and failure cannot fall back to another executable', async t => {
  const root = fixture(t), vite = fakeVite(), missing = join(root, 'missing-chromium')
  let attempted = false
  const result = await collectBrowserCoverage({ root, env: { PLAYWRIGHT_EXECUTABLE_PATH: missing }, create: vite.create,
    execute: async (_root, _script, env) => {
      assert.equal(env.PLAYWRIGHT_EXECUTABLE_PATH, missing); assert.equal(env.CHROMIUM_PATH, missing)
      attempted = true
      await assert.rejects(chromium.launch({ headless: true, executablePath: env.PLAYWRIGHT_EXECUTABLE_PATH }), /executable doesn't exist/)
      return { exitCode: 1, timedOut: false }
    } })
  assert.equal(attempted, true); assert.equal(result.status, 'failed'); assert.equal(vite.closed, true)
  assert.equal(result.harnesses.length, 1); assert.equal(result.harnesses[0].exitCode, 1)
})

test('flow diagnostics are current, sanitized and never turn a failed run into success', async t => {
  const root = fixture(t), vite = fakeVite(), directory = join(root, 'coverage/browser/flows')
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'report.json'), JSON.stringify({ failure: { stage: 'setup', category: 'OTHER' } }))
  const result = await collectBrowserCoverage({ root, env: {}, create: vite.create, execute: async (_root, script, env) => {
    completeTerminalReport(env)
    if (!script.endsWith('sonar-flow-coverage.cjs')) return { exitCode: 0, timedOut: false }
    assert.equal(existsSync(join(directory, 'report.json')), false)
    writeFileSync(join(env.SONAR_FLOW_OUTPUT, 'report.json'), JSON.stringify({ failure: { stage: 'hosts-destination', category: 'ASSERTION', message: 'PRIVATE' } }))
    return { exitCode: 1, timedOut: false }
  } })
  assert.equal(result.status, 'failed'); assert.equal(vite.closed, true)
  assert.deepEqual(result.harnesses.at(-1), { name: 'flows', coverageMode: 'node-and-browser', exitCode: 1, timedOut: false, failure: { stage: 'hosts-destination', category: 'ASSERTION' } })
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/)
})

test('failed frontend retains bounded stack coordinates without private text or changing failure', async t => {
  const root = fixture(t), vite = fakeVite()
  const result = await collectBrowserCoverage({ root, env: {}, create: vite.create, execute: async (_root, script, _env, logfile) => {
    assert.equal(script, 'tools/frontend/sonar-frontend-review.cjs')
    writeFileSync(logfile, 'AssertionError [ERR_ASSERTION]: PRIVATE selector\n    at main (/PRIVATE/sonar-frontend-review.cjs:137:5)')
    return { exitCode: 1, timedOut: false }
  } })
  assert.equal(result.status, 'failed'); assert.equal(vite.closed, true)
  assert.deepEqual(result.harnesses, [{ name: 'frontend', coverageMode: 'node-only', exitCode: 1, timedOut: false, diagnostic: { category: 'ASSERTION', line: 137, column: 5 } }])
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|selector/)
})

for (const name of ['terminal-split', 'ha', 'audit-input', 'tacacs-tls', 'security-center', 'connected-devices', 'hosts-cards', 'visual-standard', 'workspace-screens', 'workspace-resilience', 'workspace-actions', 'page-layout', 'page-layout-other', 'highlight-budget', 'vault-extension']) {
  test(`new required browser harness ${name} blocks completion on failure`, async t => {
    const root = fixture(t), vite = fakeVite(), calls = []
    const script = requiredBrowserHarnesses.find(([candidate]) => candidate === name)[1]
    const result = await collectBrowserCoverage({ root, env: {}, create: vite.create,
      execute: async (_root, current, env) => { completeTlsReport(env); calls.push(current); return { exitCode: current === script ? 7 : 0, timedOut: false } } })
    assert.equal(result.status, 'failed')
    assert.equal(vite.closed, true)
    assert.equal(calls.at(-1), script)
    assert.equal(result.harnesses.at(-1).name, name)
    assert.equal(result.harnesses.at(-1).exitCode, 7)
  })
}

for (const proof of ['missing', 'stale', 'malformed', 'incomplete', 'failed']) test(`TACACS TLS zero exit with ${proof} proof cannot pass`, async t => {
  const root = fixture(t), vite = fakeVite()
  const result = await collectBrowserCoverage({ root, env: { RUN_TACACS_TLS_UX: 'false' }, create: vite.create, execute: async (_root, script, env) => {
    completeTerminalReport(env)
    if (script.endsWith('tls-ux.test.cjs')) {
      assert.equal(env.RUN_TACACS_TLS_UX, 'true')
      if (proof !== 'missing') writeFileSync(join(env.TACACS_TLS_UX_OUTPUT, 'report.json'), proof === 'malformed' ? '{' : JSON.stringify({ passed: proof !== 'failed', captureRunId: proof === 'stale' ? 'previous-run' : env.BROWSER_COVERAGE_RUN_ID, checks: Array.from({ length: proof === 'incomplete' ? 4 : 5 }, () => 'Check') }))
    }
    return { exitCode: 0, timedOut: false }
  } })
  assert.equal(result.status, 'failed'); assert.equal(vite.closed, true)
  assert.equal(result.harnesses.at(-1).name, 'tacacs-tls')
  assert.match(result.error, /harness incomplete: tacacs-tls/)
})

for (const terminalReport of [null, { result: 'passed' }, { result: 'passed', snippets: { refreshedOnOpen: true, transientFailureRecovered: false }, resilience: {} }]) {
  test('terminal success exit without complete fresh report fails the browser gate', async t => {
    const root = fixture(t), vite = fakeVite()
    const result = await collectBrowserCoverage({ root, create: vite.create, execute: async (_root, script, env) => {
      completeTlsReport(env)
      if (script.endsWith('terminal-experience-playwright.cjs')) {
        if (terminalReport === null) rmSync(env.REPORT_PATH, { force: true })
        else writeFileSync(env.REPORT_PATH, JSON.stringify(terminalReport))
      }
      return { exitCode: 0, timedOut: false }
    } })
    assert.equal(result.status, 'failed')
    assert.equal(vite.closed, true)
  })
}

test('dependency readiness uses explicitly selected isolated cache URLs', async () => {
  const calls = []
  await waitForBrowserModules('http://127.0.0.1:1', { modulePaths: ['/@fs/workspace/coverage/browser/vite-cache/deps/vue.js', '/@fs/workspace/coverage/browser/vite-cache/deps/naive-ui.js'],
    fetcher: async url => { calls.push(url); return new Response('export const loaded = true') } })
  assert.equal(calls.length, 2)
  assert.ok(calls.every(url => url.includes('/coverage/browser/vite-cache/deps/')))
  assert.ok(calls.every(url => !url.includes('/node_modules/.vite/')))
})

test('legacy dependency imports redirect to the isolated graph instead of creating a second Vue runtime', async t => {
  const root = fixture(t), vite = fakeVite(); let checked = false
  const result = await collectBrowserCoverage({ root, create: vite.create, execute: async (_root, _script, env) => {
    completeTlsReport(env)
    if (!checked) {
      checked = true
      const response = await fetch(`${env.FRONTEND_BASE}/node_modules/.vite/deps/vue.js?v=fixture`, { redirect: 'manual' })
      assert.equal(response.status, 302)
      assert.equal(response.headers.get('location'), `/@fs${join(root, 'coverage/browser/vite-cache/deps/vue.js')}?v=fixture`)
      await response.body?.cancel()
    }
    return { exitCode: 0, timedOut: false }
  } })
  assert.equal(result.status, 'passed'); assert.equal(checked, true); assert.equal(vite.closed, true)
})

test('NA-0203: pulls only missing digest-pinned images declared by a harness', t => {
  const root = mkdtempSync(join(tmpdir(), 'pinned-images-')); t.after(() => rmSync(root, { recursive: true, force: true }))
  const digest = 'a'.repeat(64), other = 'b'.repeat(64)
  const script = join(root, 'harness.mjs')
  writeFileSync(script, `const images = { mysql: 'nodeaccess-mysql:8.4.12-1', ssh: 'lscr.io/linuxserver/openssh-server@sha256:${digest}', cached: 'example.org/team/cached@sha256:${other}' }`)
  const calls = []
  const present = image => image.endsWith(other)
  const pulled = ensurePinnedImages(script, args => {
    calls.push(args.join(' '))
    const inspect = args[0] === 'image'
    return { status: inspect && !present(args.at(-1)) ? 1 : 0 }
  })
  assert.deepEqual(pulled, [`lscr.io/linuxserver/openssh-server@sha256:${digest}`])
  assert.ok(!calls.some(call => call.includes('nodeaccess-mysql')), 'locally built images are never pulled')
  assert.ok(!calls.some(call => call.startsWith('pull') && call.endsWith(other)), 'cached images are not pulled again')
})

for (const proof of ['missing', 'invalid', 'stale', 'partial']) {
  test('SFTP transfer coverage rejects ' + proof + ' proof despite exit zero', async t => {
    const root = fixture(t), vite = fakeVite()
    const result = await collectBrowserCoverage({ root, env: {}, create: vite.create, execute: async (_root, script, env) => {
      completeTlsReport(env)
      if (script.endsWith('/sftp-transfer-playwright.cjs')) {
        const path = join(env.SFTP_TRANSFER_REPORT_DIR, 'report.json')
        if (proof === 'missing') rmSync(path)
        else if (proof === 'invalid') writeFileSync(path, '{')
        else {
          const report = JSON.parse(readFileSync(path, 'utf8'))
          if (proof === 'stale') report.captureRunId = 'old-run'
          else delete report.crossHostRelayBytes
          writeFileSync(path, JSON.stringify(report))
        }
      }
      return { exitCode: 0, timedOut: false }
    } })
    assert.equal(result.status, 'failed')
    assert.equal(result.harnesses.at(-1).name, 'sftp-transfers')
    assert.match(result.error, /harness incomplete: sftp-transfers/)
  })
}

for (const field of ["sessionDownloadBinary", "sessionDownloadEmpty", "sessionDownloadUnicode", "sessionDownloadErrors", "sessionDownloadOldCapability", "sessionDownloadOwner", "sessionDownloadContextCancel", "sessionDownloadNoRestFallback", "sessionDownloadProgressMobile"]) {
  for (const state of ['missing', 'false']) {
    test('session download coverage rejects ' + state + ' ' + field + ' despite exit zero', async t => {
      const root = fixture(t), vite = fakeVite()
      const result = await collectBrowserCoverage({ root, env: {}, create: vite.create, execute: async (_root, script, env) => {
        completeTlsReport(env)
        if (script.endsWith('/sftp-transfer-playwright.cjs')) {
          const path = join(env.SFTP_TRANSFER_REPORT_DIR, 'report.json')
          const report = JSON.parse(readFileSync(path, 'utf8'))
          if (state === 'missing') delete report[field]
          else report[field] = false
          writeFileSync(path, JSON.stringify(report))
        }
        return { exitCode: 0, timedOut: false }
      } })
      assert.equal(result.status, 'failed')
      assert.equal(result.harnesses.at(-1).name, 'sftp-transfers')
      assert.match(result.error, /harness incomplete: sftp-transfers/)
    })
  }

}
for (const proof of ['missing', 'incomplete', 'malformed']) {
  test(`presence zero exit with ${proof} proof cannot pass`, async t => {
    const root = fixture(t), vite = fakeVite()
    const result = await collectBrowserCoverage({ root, env: {}, create: vite.create,
      execute: async (_root, script, env) => {
        completeTlsReport(env)
        if (script.endsWith('/terminal-presence-playwright.cjs')) {
          if (proof === 'missing') rmSync(env.REPORT_PATH)
          else writeFileSync(env.REPORT_PATH, proof === 'malformed' ? '{' : JSON.stringify({ ok: true }))
        }
        return { exitCode: 0, timedOut: false }
      },
    })
    assert.equal(result.status, 'failed')
    assert.equal(result.harnesses.at(-1).name, 'terminal-presence')
    assert.equal(vite.closed, true)
  })
}
