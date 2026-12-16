import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { randomBytes, createHash } from 'node:crypto'
import { mkdir, mkdtemp, writeFile, readFile, rm, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { runRadiusLab } from './lab.mjs'
import { prepareFullstackImages } from './fullstack-images.mjs'
import { startBrowserServer } from './browser-server.mjs'
const { resolveExecutable } = createRequire(import.meta.url)('../shared/trusted-executable.cjs')


const root = fileURLToPath(new URL('../../', import.meta.url))
const images = Object.freeze({
  mysql: 'mysql@sha256:6ea90827b1100f8f2ae306a539f86d2c264a26ed435a2a9f75551dd5c3aeb242',
  redis: 'redis@sha256:b51665e66f00759be7c3152ad5ac3c66fb2f619c13ef62dea7cc1f9914524635',
})
const label = 'nodeaccess.radius-fullstack'
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const hostEnv = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C.UTF-8', NODE_ENV: 'test', ...(process.env.DOCKER_CONFIG ? { DOCKER_CONFIG: process.env.DOCKER_CONFIG } : {}), ...(process.env.NODE_V8_COVERAGE ? { NODE_V8_COVERAGE: process.env.NODE_V8_COVERAGE } : {}) }
function command(file, args, env = hostEnv, timeout = 30_000) {
  return new Promise(resolve => {
    const child = spawn(file, args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
    let stdout = '', stderr = '', failed = false
    const stop = () => { failed = true; try { process.kill(-child.pid, 'SIGKILL') } catch {} }
    const timer = setTimeout(stop, timeout)
    child.stdout.on('data', data => { stdout += data; if (stdout.length > 2_097_152) stop() })
    child.stderr.on('data', data => { stderr += data; if (stderr.length > 2_097_152) stop() })
    child.on('error', () => { failed = true })
    child.on('close', code => { clearTimeout(timer); resolve({ code: failed ? -1 : code, stdout, stderr }) })
  })
}
const docker = (args, timeout = 30_000) => command(resolveExecutable('docker', { cwd: root }), ['--host', 'unix:///var/run/docker.sock', ...args], hostEnv, timeout)
function result(value, category) { if (value.code !== 0) throw new Error(category); return value.stdout.trim() }
export async function runFullstackLab({ enabled = false, browser = false, phase = 'all', resilience = false } = {}) {
  if (!enabled) throw new Error('RADIUS_FULLSTACK_OPT_IN_REQUIRED')
  if (!['all', 'outage', 'admin', 'resilience'].includes(phase) || (phase === 'resilience' && (!resilience || !browser))) throw new Error('RADIUS_FULLSTACK_PHASE_INVALID')
  const runId = randomBytes(8).toString('hex'), prefix = `na0223-full-${runId}`
  const report = { changeId: 'NA-0223', runId, startedAt: new Date().toISOString(), scope: 'real-server-http-mysql-redis-freeradius',
    images, phaseSelection: phase, resilience, sourceHashes: {}, checks: [], browserChecks: [], passed: false, cleanupVerified: false, failure: null }
  if (browser) report.scope = 'chromium-frontend-real-server-mysql-redis-freeradius'
  const attempted = [], live = new Set()
  let privateDir, radiusReport, interrupted = false
  const signal = () => { interrupted = true }
  process.on('SIGINT', signal); process.on('SIGTERM', signal)
  async function remove(name) {
    const inspection = await docker(['container', 'inspect', name])
    if (inspection.code !== 0) {
      if (/No such (object|container)/.test(inspection.stderr)) return
      throw new Error('CLEANUP_INSPECTION_FAILED')
    }
    if (JSON.parse(inspection.stdout)[0].Config.Labels?.[label] !== runId) throw new Error('CLEANUP_OWNER_MISMATCH')
    result(await docker(['rm', '-f', '-v', name]), 'CLEANUP_REMOVE_FAILED'); live.delete(name)
  }
  async function start(name, network, args) {
    if (interrupted) throw new Error('LAB_INTERRUPTED')
    attempted.push(name)
    result(await docker(['run', '-d', '--name', name, '--label', `${label}=${runId}`, '--network', network,
      '--log-driver', name.includes('-api-') ? 'local' : 'none',
      ...(name.includes('-api-') ? ['--log-opt', 'max-size=1m', '--log-opt', 'max-file=2'] : []), '--pids-limit', '256', ...args]), 'CONTAINER_START_FAILED')
    live.add(name)
    const state = JSON.parse(result(await docker(['container', 'inspect', name]), 'CONTAINER_INSPECTION_FAILED'))[0]
    if (Object.keys(state.NetworkSettings.Networks).length !== 1 || !state.NetworkSettings.Networks[network]
      || !state.State.Running || Object.keys(state.HostConfig.PortBindings ?? {}).length) throw new Error('CONTAINER_ISOLATION_FAILED')
    return state.NetworkSettings.Networks[network].IPAddress
  }
  const secret = () => randomBytes(32).toString('hex')
  try {
    report.baseSha = result(await command(resolveExecutable('git', { cwd: root }), ['rev-parse', 'HEAD']), 'GIT_HEAD_FAILED')
    report.branch = result(await command(resolveExecutable('git', { cwd: root }), ['branch', '--show-current']), 'GIT_BRANCH_FAILED')
    for (const relative of ['tools/radius/fullstack-images.mjs', 'docker/backend.Dockerfile', 'tools/radius/lab.mjs', 'tools/radius/fullstack-lab.mjs', 'tools/radius/fullstack-cases.mjs', 'tools/radius/browser-server.mjs',
      ...(browser ? ['tools/radius/browser-case-helpers.mjs', 'tools/radius/browser-cases.mjs', 'tools/radius/admin-browser-cases.mjs', 'docs/security/controls-catalog.json',
        'apps/frontend/src/components/integrations/RadiusIntegrationCard.vue'] : []),
      ...(resilience ? ['tools/radius/tls-fixture.mjs', 'tools/radius/tls-lab.mjs', 'tools/radius/resilience-browser-cases.mjs'] : []),
      'apps/backend/src/server.ts', 'apps/backend/src/container.ts', 'apps/backend/src/config/env.ts', 'package-lock.json',
      'apps/backend/prisma/schema.prisma', 'apps/backend/src/modules/users/user.repository.ts',
      'apps/backend/src/modules/auth/auth-rate-limit.service.ts', 'apps/backend/src/modules/auth/login-session.registry.ts',
      ...['auth.service', 'radius-client', 'radius-config', 'radius-identity.provider', 'tenant-auth-policy.service'].map(name => `apps/backend/src/modules/auth/${name}.ts`)]) {
      report.sourceHashes[relative] = createHash('sha256').update(await readFile(path.join(root, relative))).digest('hex')
    }
    const tracked = result(await command(resolveExecutable('git', { cwd: root }), ['ls-files', '--cached', '--others', '--exclude-standard', 'apps/backend/prisma/migrations', 'apps/backend/src', 'packages/shared/src',
      ...(browser ? ['apps/frontend/src', 'apps/frontend/vite.config.ts', 'tools/manual', 'tools/security-center', 'docs/manual'] : [])]), 'SOURCE_MANIFEST_FAILED').split('\n').sort()
    const treeHash = createHash('sha256')
    for (const file of tracked) treeHash.update(file + '\0').update(await readFile(path.join(root, file)))
    report.trackedInputs = { count: tracked.length, sha256: treeHash.digest('hex'), includesUntracked: true }
    if (browser) {
      const buildHash = createHash('sha256'); let count = 0
      async function hashBuild(relative) {
        for (const item of (await readdir(path.join(root, relative), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
          const name = `${relative}/${item.name}`
          if (item.isDirectory()) await hashBuild(name)
          else if (item.isFile()) { buildHash.update(name + '\0').update(await readFile(path.join(root, name))); count++ }
          else throw new Error('UNEXPECTED_BUILD_SYMLINK')
        }
      }
      await hashBuild('apps/frontend/dist'); report.frontendBuild = { count, sha256: buildHash.digest('hex') }
    }
    await mkdir(path.join(root, '.tmp'), { recursive: true })
    privateDir = await mkdtemp(path.join(root, '.tmp/radius-fullstack-private-'))
    report.images = await prepareFullstackImages({ execute: docker, directory: privateDir, dependencies: images })
    const privateFile = async (name, content) => { const file = path.join(privateDir, name); await writeFile(file, content, { mode: 0o600 }); return file }
    const emptyEnv = await privateFile('empty.env', '')
    const mysqlPassword = secret(), redisPassword = secret(), jwtSecret = secret()
    const database = `nodeaccess_radius_${runId}`, mysql = `${prefix}-mysql`, redis = `${prefix}-redis`
    const mysqlEnv = await privateFile('mysql.env', `MYSQL_ROOT_PASSWORD=${secret()}\nMYSQL_DATABASE=${database}\nMYSQL_USER=nodeaccess_lab\nMYSQL_PASSWORD=${mysqlPassword}\n`)
    const redisConfig = await privateFile('redis.conf', `bind 0.0.0.0\nprotected-mode yes\nport 6379\nsave ""\nappendonly no\nrequirepass ${redisPassword}\n`)
    radiusReport = await runRadiusLab({ enabled: true, tls: resilience, applicationScope: report.scope, exerciseApplication: async credentials => {
      try {
        const mysqlAddress = await start(mysql, credentials.network, ['--memory', '1g', '--cpus', '1', '--env-file', mysqlEnv, images.mysql])
        const redisAddress = await start(redis, credentials.network, ['--memory', '128m', '--cpus', '0.5', '--user', `${process.getuid()}:${process.getgid()}`,
          '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--tmpfs', '/data:rw,noexec,nosuid,size=16m',
          '--mount', `type=bind,src=${redisConfig},dst=/lab/redis.conf,readonly`, images.redis, 'redis-server', '/lab/redis.conf'])
        const databaseUrl = `mysql://nodeaccess_lab:${mysqlPassword}@${mysqlAddress}:3306/${database}`, redisUrl = `redis://${redisAddress}:6379`
        report.checks.push('internal-network-no-published-ports')
        // This capability is constructed only from our inspected disposable server.
        // The unused port is an explicit outage fixture, never a wildcard target.
        const udpLabEnvironment = {
          AUTH_RADIUS_UDP_LAB: 'true',
          AUTH_RADIUS_UDP_LAB_ENDPOINTS: JSON.stringify([
            { address: credentials.address, port: credentials.port },
            { address: credentials.address, port: 18120 },
          ]),
        }
        const env = { ...hostEnv, ...udpLabEnvironment, TMPDIR: privateDir, DOTENV_CONFIG_PATH: emptyEnv, DATABASE_URL: databaseUrl, REDIS_URL: redisUrl,
          REDIS_PASSWORD: redisPassword, JWT_SECRET: jwtSecret, PEM_ENCRYPTION_KEY: secret() }
        let ready = false
        for (let attempt = 0; attempt < 90 && !interrupted; attempt++) {
          const ping = await docker(['exec', mysql, 'sh', '-c', 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --protocol=TCP -h127.0.0.1 -unodeaccess_lab "$MYSQL_DATABASE" -Nse "SELECT 1"'])
          if (ping.code === 0) { ready = true; break }
          await pause(1000)
        }
        if (!ready) throw new Error('MYSQL_READINESS_FAILED')
        const migration = result(await command(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'apps/backend/prisma/schema.prisma'], env, 180_000), 'MIGRATIONS_FAILED')
        report.migrations = Number(migration.split('\n').map(line => line.trim()).find(line => /^\d{1,6} migrations found/.test(line))?.split(' ')[0] ?? 0)
        if (!report.migrations) throw new Error('MIGRATIONS_EVIDENCE_MISSING')
        report.checks.push('empty-database-migrations-applied')
        const configFile = await privateFile('cases.json', JSON.stringify({ databaseUrl, redisUrl, redisPassword, jwtSecret,
          tenantSlug: `radius-lab-${runId}`, username: credentials.username, password: credentials.password }))
        env.RADIUS_FULLSTACK_CASES_FILE = configFile
        const worker = async mode => {
          const execution = await command(process.execPath, ['tools/radius/fullstack-cases.mjs', mode], env, 120_000)
          let parsed
          try { parsed = JSON.parse(execution.stdout.trim().split('\n').at(-1)) } catch {}
          if (parsed?.failure && /^[a-zA-Z0-9_-]+$/.test(parsed.failure)) report.failedCase = parsed.failure
          result(execution, `CASES_${mode.toUpperCase()}_FAILED`)
          if (!parsed?.passed) throw new Error(`CASES_${mode.toUpperCase()}_FAILED`)
          report.checks.push(...(parsed.checks ?? []))
        }
        await worker('seed')
        const config = JSON.parse(await readFile(configFile, 'utf8'))
        Object.assign(config, { radiusAddress: credentials.address, radiusPort: credentials.port,
          radiusSecret: credentials.secret, radiusTimeoutMs: 3000,
          ...(resilience ? { radiusTls: credentials.tls, radiusTlsPort: credentials.tlsPort } : {}) })
        const radiusConfig = await privateFile('radius.json', JSON.stringify([{ tenantId: config.tenantId, address: credentials.address,
          port: credentials.port, secret: credentials.secret, timeoutMs: 3000 }]))
        const apiEnv = await privateFile('api.env', Object.entries({ NODE_ENV: 'test', ...udpLabEnvironment, APP_MODE: 'api', APP_PORT_API: '3000',
          APP_URL: 'http://localhost', DOTENV_CONFIG_PATH: '/lab/empty.env', DATABASE_URL: `mysql://nodeaccess_lab:${mysqlPassword}@${mysql}:3306/${database}`,
          REDIS_URL: `redis://${redis}:6379`, REDIS_PASSWORD: redisPassword, JWT_SECRET: jwtSecret, PEM_ENCRYPTION_KEY: env.PEM_ENCRYPTION_KEY,
          AUTH_RADIUS_CONFIG_FILE: '/lab/radius.json', PRISMA_QUERY_ENGINE_LIBRARY: '/app/node_modules/.prisma/client/libquery_engine-linux-musl-openssl-3.0.x.so.node',
          TMPDIR: '/run/radius-app', SESSION_AUDIT_STORAGE_DIR: '/run/radius-app/session-audit', USER_AVATAR_STORAGE_DIR: '/run/radius-app/avatars',
        }).map(([key, value]) => `${key}=${value}`).join('\n') + '\n')
        async function api(phase) {
          const name = `${prefix}-api-${phase}`
          const mounts = ['node_modules', 'packages/shared', 'apps/backend/src', 'apps/backend/prisma', 'apps/backend/package.json', 'package.json'].flatMap(relative =>
            ['--mount', `type=bind,src=${path.join(root, relative)},dst=/candidate/${relative},readonly`])
          const address = await start(name, credentials.network, ['--memory', '1g', '--cpus', '1', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
            '--user', `${process.getuid()}:${process.getgid()}`, '--tmpfs', `/run/radius-app:rw,noexec,nosuid,nodev,size=128m,mode=0700,uid=${process.getuid()},gid=${process.getgid()}`, ...mounts,
            '--mount', `type=bind,src=${radiusConfig},dst=/lab/radius.json,readonly`, '--mount', `type=bind,src=${emptyEnv},dst=/lab/empty.env,readonly`,
            '--env-file', apiEnv, '-w', '/candidate', '--entrypoint', 'node', report.images.runtime,
            '--import', 'tsx', 'apps/backend/src/server.ts'])
          config.baseUrl = `http://${address}:3000`; await writeFile(configFile, JSON.stringify(config), { mode: 0o600 })
          let healthy = false
          for (let attempt = 0; attempt < 60 && !interrupted; attempt++) {
            try { const response = await fetch(`${config.baseUrl}/health/ready`, { signal: AbortSignal.timeout(1000) }); if (response.ok) { healthy = true; break } } catch {}
            if (result(await docker(['inspect', '--format', '{{.State.Running}}', name]), 'API_INSPECTION_FAILED') !== 'true') break
            await pause(500)
          }
          if (!healthy) {
            const diagnostic = await docker(['logs', '--tail', '40', name])
            report.startupErrorCodes = [...new Set(`${diagnostic.stdout}\n${diagnostic.stderr}`.match(/\b(?:ERR_[A-Z_]+|EACCES|ENOENT|P\d{4}|RADIUS_CONFIGURATION_INVALID)\b/g) ?? [])]
            throw new Error('API_READINESS_FAILED')
          }
          report.checks.push(`real-server-ready-${phase}`); return name
        }
        async function browserPhase(phase) {
          if (!browser) return
          const server = await startBrowserServer(config.baseUrl)
          try {
            config.browserUrl = server.url; config.browserArtifactsDir = path.join(root, '.tmp/radius-browser', runId, phase)
            await mkdir(config.browserArtifactsDir, { recursive: true, mode: 0o700 })
            await writeFile(configFile, JSON.stringify(config), { mode: 0o600 })
            const execution = await command(process.execPath,
              [phase === 'resilience' ? 'tools/radius/resilience-browser-cases.mjs' : phase === 'admin' ? 'tools/radius/admin-browser-cases.mjs' : 'tools/radius/browser-cases.mjs', phase], env, 240_000)
            let parsed
            try { parsed = JSON.parse(execution.stdout.trim().split('\n').at(-1)) } catch {}
            if (parsed?.failure && /^[a-zA-Z0-9_-]+$/.test(parsed.failure)) report.failedCase = parsed.failure
            report.browserChecks.push({ phase, ...(parsed ?? { passed: false }) })
            result(execution, 'BROWSER_CASES_FAILED')
            if (!parsed?.passed) throw new Error('BROWSER_CASES_FAILED')
          } finally { await server.close() }
        }
        if (phase === 'all') {
          const normal = await api('normal'); await worker('test'); await browserPhase('normal'); await remove(normal)
        }
        if (phase === 'all' || phase === 'outage') {
          await writeFile(radiusConfig, JSON.stringify([{ tenantId: config.tenantId, address: credentials.address,
            port: 18120, secret: credentials.secret, timeoutMs: 500 }]), { mode: 0o600 })
          const outage = await api('outage'); await worker('outage'); await browserPhase('outage'); await remove(outage)
        }
        if (browser && (phase === 'all' || phase === 'admin')) {
          await writeFile(radiusConfig, '[]', { mode: 0o600 })
          const admin = await api('admin'); await browserPhase('admin'); await remove(admin)
        }
        if (browser && resilience && (phase === 'all' || phase === 'resilience')) {
          await writeFile(radiusConfig, '[]', { mode: 0o600 })
          const resilient = await api('resilience'); await browserPhase('resilience'); await remove(resilient)
        }
      } catch (error) { report.failure = /^[A-Z_]+$/.test(error.message) ? error.message : 'FULLSTACK_ASSERTION_FAILED'; throw new Error('FULLSTACK_FAILED') }
      finally { let failed = false; for (const name of [...live].reverse()) { try { await remove(name) } catch { failed = true } } if (failed) throw new Error('CLEANUP_FAILED') }
    } })
    report.protocolChecks = radiusReport.checks; report.radiusRunId = radiusReport.runId
    report.passed = radiusReport.passed && !report.failure && !interrupted
    if (!report.passed && !report.failure) report.failure = radiusReport.failure ?? 'LAB_INTERRUPTED'
  } catch (error) { report.failure = /^[A-Z_]+$/.test(error.message) ? error.message : 'FULLSTACK_SETUP_FAILED' }
  finally {
    let clean = true
    for (const name of [...new Set(attempted)].reverse()) { try { await remove(name) } catch { clean = false } }
    try { clean = !result(await docker(['ps', '-aq', '--filter', `label=${label}=${runId}`]), 'CLEANUP_CHECK_FAILED') && clean } catch { clean = false }
    if (privateDir) { try { await rm(privateDir, { recursive: true, force: true }) } catch { clean = false } }
    report.cleanupVerified = clean && (!radiusReport || radiusReport.cleanupVerified)
    report.passed = report.passed && report.cleanupVerified; report.finishedAt = new Date().toISOString()
    process.off('SIGINT', signal); process.off('SIGTERM', signal)
  }
  return report
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await runFullstackLab({ enabled: process.env.NODEACCESS_RADIUS_FULLSTACK_LAB === 'true', browser: process.env.NODEACCESS_RADIUS_BROWSER_LAB === 'true', phase: process.env.NODEACCESS_RADIUS_LAB_PHASE ?? 'all', resilience: process.env.NODEACCESS_RADIUS_RESILIENCE_LAB === 'true' })
  const directory = path.join(root, '.tmp/radius-fullstack'); await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, `${report.runId}.json`), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 })
  console.log(JSON.stringify(report)); process.exitCode = report.passed ? 0 : 1
}
