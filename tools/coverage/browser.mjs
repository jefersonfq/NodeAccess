import { readFileSync, mkdirSync, openSync, closeSync, writeFileSync, rmSync, chmodSync, lstatSync, realpathSync, existsSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { chromium } from 'playwright'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
const { readFlowFailure } = createRequire(import.meta.url)('../frontend/sonar-flow-diagnostics.cjs')
const { readHarnessDiagnostic } = createRequire(import.meta.url)('./harness-diagnostics.cjs')
const { manualPlugin } = createRequire(import.meta.url)('../manual/build.cjs')
const { securityCenterPlugin } = createRequire(import.meta.url)('../security-center/build.cjs')
const { resolveExecutable } = createRequire(import.meta.url)('../shared/trusted-executable.cjs')
export const requiredBrowserHarnesses = [
  ['frontend', 'tools/frontend/sonar-frontend-review.cjs'], ['table', 'tools/sonarqube/table-review.cjs'],
  ['terminal', 'tools/frontend/terminal-experience-playwright.cjs'],
  ['terminal-split', 'tools/frontend/terminal-split-layout-playwright.cjs'],
  ['terminal-presence', 'tools/frontend/terminal-presence-playwright.cjs'], ['platform', 'tools/frontend/platform-settings-playwright.cjs'],
  ['flows', 'tools/frontend/sonar-flow-coverage.cjs'],
  ['sftp-transfers', 'tools/frontend/sftp-transfer-playwright.cjs'],
  ['forwardings', 'tools/frontend/forwardings-resilience-playwright.cjs'],
  ['forwarding-lifecycle', 'tools/frontend/forwardings-lifecycle-playwright.cjs'],
  ['oidc-admin', 'tools/frontend/oidc-admin-playwright.cjs'],
  ['jira-integration', 'tools/frontend/jira-integration-playwright.cjs'],
  ['sftp-manager', 'tools/frontend/sftp-file-manager-harness.cjs'],
  ['ha', 'tools/frontend/ha-playwright-smoke.cjs'],
  ['audit-input', 'tools/frontend/audit-input-safety-playwright.cjs'],
  ['tacacs-tls', 'tools/network-access/tls-ux.test.cjs'],
  ['security-center', 'tools/frontend/security-center-playwright.cjs'],
  ['connected-devices', 'tools/frontend/connected-devices-playwright.cjs'],
  ['hosts-cards', 'tools/frontend/hosts-cards-playwright.cjs'],
  ['visual-standard', 'tools/frontend/visual-standard-playwright.cjs'],
  ['workspace-screens', 'tools/frontend/workspace-screens-playwright.cjs'],
  ['workspace-resilience', 'tools/frontend/workspace-resilience-playwright.cjs'],
  ['workspace-actions', 'tools/frontend/workspace-actions-playwright.cjs'],
  ['page-layout', 'tools/frontend/page-layout-playwright.cjs'],
  ['page-layout-other', 'tools/frontend/page-layout-other-playwright.cjs'],
  ['highlight-budget', 'tools/frontend/terminal-highlight-budget.mjs'],
  ['vault-extension', 'tools/vault-extension/extension-smoke.mjs'],
  ['vault-sites', 'tools/vault-extension/sites-smoke.mjs'],
  ['vault-adoption', 'tools/vault-extension/adoption-smoke.mjs'],
  ['vault-site-assistance', 'tools/vault-extension/site-assistance-browser.mjs'],
  ['vault-site-terminal', 'tools/vault-extension/site-terminal-real.mjs'],
  ['vault-sites-volume', 'tools/vault-extension/sites-volume-smoke.cjs'],
  ['vault-site-assistance-dom', 'tools/vault-extension/site-assistance-dom-coverage.mjs'],
]

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
/**
 * NA-0203: a clean CI runner has no cached public fixture images. Pull only the digest-pinned
 * references declared in the harness source, by that exact digest; locally built images are untouched.
 */
export function ensurePinnedImages(scriptFile, run = (args, timeout) => spawnSync(resolveExecutable('docker'), args, { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'pipe'] })) {
  // Quoted references only; the class excludes '@' so matching stays linear (no backtracking).
  let source
  try { source = readFileSync(scriptFile, 'utf8') } catch { return [] } // the harness itself reports a missing script
  const refs = [...new Set([...source.matchAll(/'([^'\s@]+@sha256:[a-f0-9]{64})'/g)].map(match => match[1]).filter(ref => ref.includes('/')))]
  const pulled = []
  for (const ref of refs) {
    if (run(['image', 'inspect', '--format', '{{.Id}}', ref], 30_000).status === 0) continue
    if (run(['pull', '--quiet', ref], 300_000).status === 0) pulled.push(ref)
  }
  return pulled
}
export function executeBrowserHarness(root, script, env, logfile, timeoutMs = 120_000) {
  return new Promise((resolveRun, reject) => {
    const fd = openSync(logfile, 'w', 0o600)
    const child = spawn(process.execPath, [join(root, script)], { cwd: root, env, stdio: ['ignore', fd, fd], detached: process.platform !== 'win32' })
    let timedOut = false, force, settled = false
    const stop = signal => {
      try { process.kill(process.platform === 'win32' ? child.pid : -child.pid, signal) } catch { /* Process already closed. */ }
    }
    const timer = setTimeout(() => { timedOut = true; stop('SIGTERM'); force = setTimeout(() => stop('SIGKILL'), 5000) }, timeoutMs)
    const finish = (error, code) => {
      if (settled) return
      settled = true; clearTimeout(timer); clearTimeout(force); closeSync(fd)
      if (error) reject(error)
      else resolveRun({ exitCode: code ?? 1, timedOut })
    }
    child.once('error', error => finish(error))
    child.once('close', code => {
      // The leader may exit on SIGTERM while a descendant survives in its private group.
      // Escalate now, before finish cancels the fallback timer; never retain a delayed PID target.
      if (timedOut) stop('SIGKILL')
      finish(null, code)
    })
  })
}
export async function waitForBrowserModules(base, { timeoutMs = 60_000, fetcher = fetch, modulePaths = ['vue.js', 'naive-ui.js'].map(name => `/node_modules/.vite/deps/${name}`) } = {}) {
  const deadline = performance.now() + timeoutMs
  for (const module of modulePaths) {
    let ready = false
    while (performance.now() < deadline) {
      try {
        const response = await fetcher(`${base}${module}`, { signal: AbortSignal.timeout(Math.max(1, Math.min(3000, Math.floor(deadline - performance.now())))) })
        await response.arrayBuffer()
        if (response.ok) { ready = true; break }
      } catch { /* Bounded readiness retry while Vite prebundles dependencies. */ }
      await new Promise(resolveWait => setTimeout(resolveWait, 100))
    }
    if (!ready) throw new Error('Browser fixture dependencies did not become ready')
  }
}
export async function collectBrowserCoverage({ root = projectRoot, env = process.env, create = createServer, execute = executeBrowserHarness } = {}) {
  const output = join(root, 'coverage/browser')
  if (realpathSync(root) !== resolve(root)) throw new Error('Unsafe browser coverage root')
  for (const directory of [join(root, 'coverage'), output]) {
    if (!existsSync(directory)) mkdirSync(directory, { mode: 0o700 })
    if (!lstatSync(directory).isDirectory() || lstatSync(directory).isSymbolicLink() || realpathSync(directory) !== resolve(directory)) throw new Error('Unsafe browser coverage output directory')
  }
  chmodSync(output, 0o700)
  rmSync(join(output, 'chromium-v8'), { recursive: true, force: true })
  const result = { status: 'failed', phase: 'setup', captureRunId: randomUUID(), coverageSession: env.NODEACCESS_COVERAGE_SESSION ?? null, startedAt: new Date().toISOString(), kind: 'real Chromium; Node and mapped browser coverage are collected separately', harnesses: [] }
  let server
  try {
    const executablePath = env.PLAYWRIGHT_EXECUTABLE_PATH || chromium.executablePath()
    server = await create({ configFile: false, root: join(root, 'apps/frontend'), cacheDir: join(output, 'vite-cache'), logLevel: 'error',
      plugins: [vue(), { name: 'coverage-isolated-fixture', configureServer(vite) {
        vite.middlewares.use((request, response, next) => {
          // Older fixtures import the default Vite URL explicitly. Redirect them to
          // the same isolated dependency graph used by transformed application modules.
          const dependency = /^\/node_modules\/\.vite\/deps\/([A-Za-z0-9_.-]+)(\?[^#]*)?$/.exec(request.url ?? '')
          if (dependency && dependency[1] !== '.' && dependency[1] !== '..') {
            response.statusCode = 302
            response.setHeader('location', `/@fs${join(output, 'vite-cache/deps', dependency[1])}${dependency[2] ?? ''}`)
            response.end(); return
          }
          if (request.url === '/') { response.setHeader('content-type', 'text/html'); response.end('<!doctype html><html><body><main>Isolated coverage fixture</main></body></html>'); return }
          if (request.url?.startsWith('/api/')) { response.statusCode = 404; response.end('No backend in coverage fixture'); return }
          next()
        })
      } }, manualPlugin(), securityCenterPlugin(root)],
      resolve: { alias: { '@': join(root, 'apps/frontend/src') } },
      optimizeDeps: { include: ['vue', 'naive-ui'], entries: ['index.html'] },
      server: { host: '127.0.0.1', port: 0, strictPort: false, proxy: {}, fs: { allow: [root] }, cors: { origin: 'https://login.example.test' } },
    })
    result.phase = 'listen'
    await server.listen()
    await server.environments?.client?.depsOptimizer?.scanProcessing
    const address = server.httpServer.address()
    if (!address || typeof address === 'string' || address.address !== '127.0.0.1') throw new Error('Browser fixture must bind loopback')
    const base = `http://127.0.0.1:${address.port}`
    result.origin = base
    result.phase = 'readiness'
    await waitForBrowserModules(base, { modulePaths: ['vue.js', 'naive-ui.js'].map(name => `/@fs${join(output, 'vite-cache/deps', name)}`) })
    result.phase = 'harness'
    for (const [name, script] of requiredBrowserHarnesses) {
      const directory = join(output, name); mkdirSync(directory, { mode: 0o700, recursive: true })
      const childEnv = { ...env, FRONTEND_BASE: base, SONAR_REVIEW_OUTPUT: directory, SONAR_FLOW_OUTPUT: directory, BROWSER_COVERAGE_DIR: join(output, 'chromium-v8'), BROWSER_COVERAGE_RUN_ID: result.captureRunId,
        SONAR_ASSIGNED: join(root, 'docs/changes/2026/11/NA-0087-sonar-frontend/dispositions.json') }
      delete childEnv.SONAR_TOKEN; delete childEnv.SONAR_REVIEW_TOKEN; delete childEnv.CHROMIUM_PATH
      delete childEnv.CHROMIUM_CDP_URL; delete childEnv.NETWORK_DEVICE_PROFILE
      for (const key of Object.keys(childEnv)) if (key.endsWith('_REVIEW') || key.endsWith('_SMOKE')) delete childEnv[key]
      for (const key of ['REPORT_PATH', 'SCREENSHOT_PATH', 'AUTOCOMPLETE_SCREENSHOT_PATH', 'AUTOCOMPLETE_MOBILE_SCREENSHOT_PATH', 'THEME_SCREENSHOT_PATH', 'HIGHLIGHT_SCREENSHOT_PATH']) childEnv[key] = join(directory, key === 'REPORT_PATH' ? 'report.json' : key.toLowerCase() + '.png')
      delete childEnv.SFTP_TRANSFER_REPORT_DIR
      if (name === 'sftp-manager') {
        childEnv.REPORT_PATH = join(directory, 'manager.json')
        childEnv.SFTP_TRANSFER_REPORT_DIR = directory
      }
      if (name === 'sftp-transfers') {
        childEnv.SFTP_TRANSFER_REPORT_DIR = directory
        rmSync(join(directory, 'report.json'), { force: true })
      }
      childEnv.ARTIFACTS_DIR = directory
      childEnv.AUDIT_INPUT_OUTPUT = directory
      childEnv.HIGHLIGHT_BUDGET_OUTPUT = directory
      delete childEnv.RUN_TACACS_TLS_UX; delete childEnv.TACACS_TLS_UX_OUTPUT
      delete childEnv.RUN_SITE_TERMINAL_REAL
      if (name === 'vault-site-terminal') childEnv.RUN_SITE_TERMINAL_REAL = 'true'
      if (name === 'tacacs-tls') {
        childEnv.RUN_TACACS_TLS_UX = 'true'
        childEnv.TACACS_TLS_UX_OUTPUT = directory
        rmSync(join(directory, 'report.json'), { force: true })
      }
      // DOM-only frontend/table fixtures have no source capture hook; budget owns
      // a separate Vite origin and the extension smoke loads its own unpacked build.
      // Their real browser assertions still run with Node V8.
      const nodeOnly = ['frontend', 'table', 'highlight-budget'].includes(name) || (script.startsWith('tools/vault-extension/') && name !== 'vault-site-assistance-dom')
      const coverageMode = nodeOnly ? 'node-only' : 'node-and-browser'
      if (coverageMode === 'node-only') {
        delete childEnv.BROWSER_COVERAGE_DIR
        delete childEnv.BROWSER_COVERAGE_RUN_ID
      }
      childEnv.PLAYWRIGHT_EXECUTABLE_PATH = executablePath
      childEnv.CHROMIUM_PATH = executablePath
      if (name === 'flows' || name === 'terminal' || name === 'terminal-presence') rmSync(join(directory, 'report.json'), { force: true })
      // This additional lab builds an isolated backend and provisions disposable
      // database/SSH containers. Existing browser deadlines remain unchanged.
      if (name === 'vault-site-terminal') ensurePinnedImages(join(root, script))
      const timeoutMs = name === 'vault-site-terminal' ? 600_000 : 120_000
      const run = await execute(root, script, childEnv, join(output, `${name}.log`), timeoutMs)
      const failure = name === 'flows' && (run.exitCode !== 0 || run.timedOut) ? readFlowFailure(directory) : undefined
      const diagnostic = run.exitCode !== 0 || run.timedOut ? readHarnessDiagnostic(join(output, `${name}.log`), script) : undefined
      result.harnesses.push({ name, coverageMode, ...run, ...(failure ? { failure } : {}), ...(diagnostic ? { diagnostic } : {}) })
      if (run.exitCode !== 0 || run.timedOut) throw new Error(`Browser coverage harness failed: ${name}`)
      if (name === 'sftp-transfers') {
        let report
        try { report = JSON.parse(readFileSync(join(directory, 'report.json'), 'utf8')) } catch { /* Missing proof fails below. */ }
        const checks = ['passed', 'savedDownloadBytes', 'emptyDownload', 'failedDownloadNoFile', 'localPaste', 'localDrop', 'editablePasteIgnored', 'remoteCopyPaste', 'internalFolderDrop', 'dragContainsOnlyOpaqueToken', 'crossHostRelayBytes', 'preflightReadOnly', 'conflict', 'writePermissionFailure', 'narrow', 'staleTenantStopsUpload', 'unsupportedPasteFallback', 'staleTenantStopsNativeDownload', 'sessionDownloadBinary', 'sessionDownloadEmpty', 'sessionDownloadUnicode', 'sessionDownloadErrors', 'sessionDownloadOldCapability', 'sessionDownloadOwner', 'sessionDownloadContextCancel', 'sessionDownloadNoRestFallback', 'sessionDownloadProgressMobile']
        if (report?.captureRunId !== childEnv.BROWSER_COVERAGE_RUN_ID || checks.some(key => report?.[key] !== true)) throw new Error('Browser coverage harness incomplete: sftp-transfers')
      }
      if (name === 'terminal') {
        const terminal = JSON.parse(readFileSync(join(directory, 'report.json'), 'utf8'))
        if (terminal?.result !== 'passed' || terminal.snippets?.refreshedOnOpen !== true || terminal.snippets?.transientFailureRecovered !== true || !terminal.resilience) {
          throw new Error('Browser coverage harness incomplete: terminal')
        }
      }
      if (name === 'terminal-presence') {
        const presence = JSON.parse(readFileSync(join(directory, 'report.json'), 'utf8'))
        if (presence?.ok !== true || presence.focusAndInputPreserved !== true || presence.recoverySilent !== true || presence.mobile !== true) {
          throw new Error('Browser coverage harness incomplete: terminal-presence')
        }
      }
      if (name === 'tacacs-tls') {
        let report
        try { report = JSON.parse(readFileSync(join(directory, 'report.json'), 'utf8')) } catch { /* Missing or malformed proof cannot pass. */ }
        if (report?.passed !== true || report.captureRunId !== result.captureRunId || !Array.isArray(report.checks) || report.checks.length !== 5 || report.checks.some(check => typeof check !== 'string' || !check.trim())) {
          throw new Error('Browser coverage harness incomplete: tacacs-tls')
        }
      }
    }
    result.status = 'passed'
    result.phase = 'complete'
  } catch (error) { result.error = error instanceof Error ? error.message : 'Browser coverage failed' }
  finally {
    if (server) {
      try { await server.close() } catch { result.status = 'failed'; result.phase = 'cleanup'; result.error = 'Browser fixture cleanup failed' }
    }
    result.finishedAt = new Date().toISOString()
    writeFileSync(join(output, 'summary.json'), JSON.stringify(result, null, 2) + '\n', { mode: 0o600 })
  }
  return result
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await collectBrowserCoverage()
  console.log(JSON.stringify(result))
  process.exitCode = result.status === 'passed' ? 0 : 1
}
