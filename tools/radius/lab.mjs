import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createTlsFixture } from './tls-fixture.mjs'
const { resolveExecutable } = createRequire(import.meta.url)('../shared/trusted-executable.cjs')


const root = fileURLToPath(new URL('../../', import.meta.url))
export const IMAGE = 'freeradius/freeradius-server@sha256:41846934e7c38c17ac43be6a9e66413849a63d76d6457c1683822063f8392219'
const label = 'nodeaccess.radius-lab'

// Never return client output: verbose RADIUS tools include passwords and attributes.
export function classifyReply(result) {
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  if (result.error || result.signal || output.length > 65_536) return 'tool_error'
  const replies = [...output.matchAll(/^Received (Access-Accept|Access-Reject|Access-Challenge)\b/gm)].map(match => match[1])
  if (replies.length === 1 && !output.includes('No reply from server')) {
    if (replies[0] === 'Access-Accept' && result.status === 0) return 'accept'
    if (replies[0] === 'Access-Reject' && result.status === 1) return 'reject'
    if (replies[0] === 'Access-Challenge' && result.status === 0) return 'challenge'
  }
  if (!replies.length && result.status === 1 && output.includes('No reply from server')) return 'no_reply'
  return 'tool_error'
}

function docker(args, input, timeout = 15_000) {
  return spawnSync(resolveExecutable('docker', { cwd: root }), ['--host', 'unix:///var/run/docker.sock', ...args], {
    cwd: root, encoding: 'utf8', input, timeout, maxBuffer: 65_536,
    env: { ...process.env, DOCKER_CONTEXT: '', DOCKER_HOST: 'unix:///var/run/docker.sock', DOCKER_TLS_VERIFY: '', DOCKER_CERT_PATH: '' },
  })
}

export async function runRadiusLab({ enabled = false, execute = docker, exerciseApplication, tls = false, applicationScope = 'freeradius-and-nodeaccess-http-synthetic-persistence' } = {}) {
  if (!enabled) throw new Error('RADIUS_LAB_OPT_IN_REQUIRED')
  function checked(args, category, input) {
    const result = execute(args, input)
    if (result.status !== 0 || result.error) throw new Error(category)
    return result.stdout.trim()
  }
  function inspect(kind, name) {
    return JSON.parse(checked([kind, 'inspect', name], 'RESOURCE_INSPECTION_FAILED'))[0]
  }
  const runId = randomBytes(8).toString('hex')
  const network = `na0223-radius-${runId}`
  const server = `${network}-server`
  const ownedClients = []
  let networkAttempted = false, serverAttempted = false, interrupted = false, privateDir
  const onSignal = () => { interrupted = true }
  process.on('SIGINT', onSignal)
  process.on('SIGTERM', onSignal)
  const report = {
    changeId: 'NA-0223', runId, startedAt: new Date().toISOString(),
    baseSha: null, dockerVersion: null, sourceHashes: {},
    image: IMAGE, serverVersion: null, scope: 'freeradius-protocol-laboratory-only',
    nodeAccessLoginIntegrated: false, isolated: false, checks: [], passed: false,
    cleanupVerified: false, failure: null,
  }
  try {
    report.dockerVersion = checked(['version', '--format', '{{.Server.Version}}'], 'DOCKER_UNAVAILABLE')
    const git = spawnSync(resolveExecutable('git', { cwd: root }), ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' })
    report.baseSha = git.status === 0 ? git.stdout.trim() : null
    for (const name of ['lab.mjs', 'lab.test.mjs']) report.sourceHashes[name] = createHash('sha256').update(await readFile(new URL(name, import.meta.url))).digest('hex')
    const temporary = path.join(root, '.tmp')
    await mkdir(temporary, { recursive: true })
    privateDir = await mkdtemp(path.join(temporary, 'radius-secrets-'))
    const secret = randomBytes(32).toString('hex'), wrongSecret = randomBytes(32).toString('hex')
    const password = randomBytes(24).toString('hex')
    const user = `lab-${runId}@example.test`
    checked(['image', 'inspect', IMAGE], 'IMAGE_NOT_AVAILABLE')
    networkAttempted = true
    checked(['network', 'create', '--internal', '--label', `${label}=${runId}`, network], 'NETWORK_CREATE_FAILED')
    const net = inspect('network', network)
    const subnet = net.IPAM.Config[0].Subnet
    if (!net.Internal || !/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(subnet)) throw new Error('NETWORK_NOT_ISOLATED')
    const tlsConfiguration = tls ? await createTlsFixture(privateDir, subnet) : undefined
    const files = {
      'clients.conf': `client laboratory {\n ipaddr = ${subnet}\n secret = ${secret}\n require_message_authenticator = yes\n}\n`,
      authorize: `${user} Cleartext-Password := "${password}"\n`,
      secret: `${secret}\n`, 'wrong-secret': `${wrongSecret}\n`,
    }
    for (const [name, value] of Object.entries(files)) await writeFile(path.join(privateDir, name), value, { mode: 0o600 })
    const mount = (source, target) => ['--mount', `type=bind,src=${path.join(privateDir, source)},dst=${target},readonly`]
    serverAttempted = true
    checked(['run', '-d', '--name', server, '--label', `${label}=${runId}`, '--network', network,
      '--log-driver', tls ? 'local' : 'none', ...(tls ? ['--log-opt', 'max-size=1m', '--log-opt', 'max-file=2'] : []), '--memory', '256m', '--cpus', '1', '--pids-limit', '128',
      ...mount('clients.conf', '/lab/clients.conf'), ...mount('authorize', '/lab/authorize'),
      ...(tls ? ['ca.pem', 'server.key', 'server.pem', 'radsec'].flatMap(name => mount(name, `/lab/${name}`)) : []),
      '--tmpfs', '/run/radius-lab:rw,noexec,nosuid,nodev,size=1m',
      '--entrypoint', '/bin/sh', IMAGE, '-ec',
      'cp /lab/clients.conf /run/radius-lab/clients.conf; cp /lab/authorize /run/radius-lab/authorize; '
      + (tls ? 'cp /lab/ca.pem /lab/server.key /lab/server.pem /lab/radsec /run/radius-lab/; openssl rehash /run/radius-lab; ln -sf /run/radius-lab/radsec /etc/raddb/sites-enabled/radsec; ' : '')
      + 'chmod 755 /run/radius-lab; chown freerad:freerad /run/radius-lab/*; chmod 600 /run/radius-lab/*; ln -sf /run/radius-lab/clients.conf /etc/raddb/clients.conf; ln -sf /run/radius-lab/authorize /etc/raddb/mods-config/files/authorize; exec /usr/sbin/freeradius -f -l stdout'], 'SERVER_START_FAILED')
    const state = inspect('container', server)
    if (Object.keys(state.HostConfig.PortBindings ?? {}).length || Object.keys(state.NetworkSettings.Networks).length !== 1
      || !state.NetworkSettings.Networks[network] || !state.State.Running) throw new Error('SERVER_NOT_ISOLATED')
    report.isolated = true
    let counter = 0
    function request({ username = user, pass = password, key = 'secret', port = 1812, authenticator = true } = {}) {
      if (interrupted) throw new Error('LAB_INTERRUPTED')
      const client = `${network}-client-${counter++}`
      ownedClients.push(client)
      // radclient 3.2.11 adds MA automatically; !* explicitly disables it for the negative case.
      const packet = `User-Name = "${username}"\nUser-Password = "${pass}"\n${authenticator ? 'Message-Authenticator = 0x00\n' : 'Message-Authenticator !* 0x00\n'}\n`
      const result = execute(['run', '--rm', '-i', '--name', client, '--label', `${label}=${runId}`,
        '--network', network, '--log-driver', 'none', '--memory', '128m', '--pids-limit', '32',
        ...mount(key, '/lab/secret'), '--entrypoint', '/usr/bin/radclient', IMAGE,
        '-b', '-x', '-r', '1', '-t', '3', '-S', '/lab/secret', `${server}:${port}`, 'auth'], packet)
      return classifyReply(result)
    }
    let ready = false
    for (let attempt = 0; attempt < 10; attempt++) {
      if (request() === 'accept') { ready = true; break }
      await new Promise(resolve => setTimeout(resolve, 300))
    }
    if (!ready) {
      if (tls) { const diagnostic = execute(['logs', '--tail', '30', server]); await writeFile(path.join(root, '.tmp/radius-tls-startup.log'), `${diagnostic.stdout ?? ''}\n${diagnostic.stderr ?? ''}`, { mode: 0o600 }) }
      throw new Error('SERVER_READINESS_FAILED')
    }
    const version = checked(['exec', server, '/usr/sbin/freeradius', '-v'], 'VERSION_FAILED').match(/FreeRADIUS Version (\d+\.\d+\.\d+)/)
    if (!version || version[1] !== '3.2.11') throw new Error('UNEXPECTED_SERVER_VERSION')
    report.serverVersion = version[1]
    for (const [name, options, expected] of [
      ['valid_password', {}, 'accept'],
      ['wrong_password', { pass: randomBytes(24).toString('hex') }, 'reject'],
      ['unknown_user', { username: `missing-${runId}@example.test` }, 'reject'],
      ['wrong_shared_secret', { key: 'wrong-secret' }, 'no_reply'],
      ['missing_message_authenticator', { authenticator: false }, 'no_reply'],
      ['unavailable_udp_port', { port: 18120 }, 'no_reply'],
    ]) {
      const start = performance.now(), observed = request(options)
      report.checks.push({ name, expected, observed, passed: observed === expected, durationMs: Math.round(performance.now() - start) })
    }
    report.passed = report.checks.every(check => check.passed)
    if (!report.passed) report.failure = 'PROTOCOL_EXPECTATION_FAILED'
    if (report.passed && exerciseApplication) {
      try {
        await exerciseApplication(Object.freeze({ address: state.NetworkSettings.Networks[network].IPAddress,
          port: 1812, secret, username: user, password, network, ...(tls ? { tls: tlsConfiguration, tlsPort: 2083 } : {}) }))
        report.nodeAccessLoginIntegrated = true
        report.scope = applicationScope
      } catch {
        if (tls) { const diagnostic = execute(['logs', '--tail', '30', server]); await writeFile(path.join(root, '.tmp/radius-tls-application.log'), `${diagnostic.stdout ?? ''}\n${diagnostic.stderr ?? ''}`, { mode: 0o600 }) }
        report.passed = false
        report.failure = 'APPLICATION_CHECK_FAILED'
      }
    }
  } catch (error) {
    const allowed = ['DOCKER_UNAVAILABLE', 'IMAGE_NOT_AVAILABLE', 'NETWORK_CREATE_FAILED', 'NETWORK_NOT_ISOLATED', 'SERVER_START_FAILED',
      'SERVER_NOT_ISOLATED', 'VERSION_FAILED', 'UNEXPECTED_SERVER_VERSION', 'LAB_INTERRUPTED', 'SERVER_READINESS_FAILED', 'RESOURCE_INSPECTION_FAILED']
    report.failure = allowed.includes(error.message) ? error.message : 'LAB_SETUP_FAILED'
  } finally {
    let clean = true
    for (const name of [...ownedClients, ...(serverAttempted ? [server] : [])]) {
      try {
        const found = execute(['container', 'inspect', name])
        if (found.status === 0) {
          const resource = JSON.parse(found.stdout)[0]
          if (resource.Config.Labels?.[label] !== runId || execute(['rm', '-f', name]).status !== 0) clean = false
        }
      } catch { clean = false }
    }
    if (networkAttempted) {
      try {
        const found = execute(['network', 'inspect', network])
        if (found.status === 0) {
          const resource = JSON.parse(found.stdout)[0]
          if (resource.Labels?.[label] !== runId || execute(['network', 'rm', network]).status !== 0) clean = false
        }
      } catch { clean = false }
    }
    try {
      const containers = checked(['ps', '-aq', '--filter', `label=${label}=${runId}`], 'CLEANUP_CHECK_FAILED')
      const networks = checked(['network', 'ls', '-q', '--filter', `label=${label}=${runId}`], 'CLEANUP_CHECK_FAILED')
      clean = clean && !containers && !networks
    } catch { clean = false }
    if (privateDir) {
      try { await rm(privateDir, { recursive: true, force: true }) } catch { clean = false }
    }
    process.off('SIGINT', onSignal)
    process.off('SIGTERM', onSignal)
    report.cleanupVerified = clean
    report.passed = report.passed && clean && !interrupted
    report.finishedAt = new Date().toISOString()
  }
  return report
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await runRadiusLab({ enabled: process.env.NODEACCESS_RADIUS_LAB === 'true' })
  const directory = path.join(root, '.tmp', 'radius-lab')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, `${report.runId}.json`), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 })
  await writeFile(path.join(directory, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 })
  console.log(JSON.stringify(report))
  process.exitCode = report.passed ? 0 : 1
}
