import { runRadiusLab } from './lab.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export async function runTlsLab({ RadiusClient, environment = process.env } = {}) {
  if (typeof RadiusClient !== 'function') throw new Error('RADIUS_TLS_CLIENT_REQUIRED')
const checks = []
const observations = []
let failureStage = null
const report = await runRadiusLab({ enabled: environment.NODEACCESS_RADIUS_TLS_LAB === 'true', tls: true,
  applicationScope: 'real-freeradius-mtls-nodeaccess-transport', exerciseApplication: async c => {
    const events = [], client = new RadiusClient(event => { events.push(event); observations.push({ endpoint: event.endpoint, status: event.status, category: event.category, durationMs: event.durationMs }) })
    const config = { tenantId: 1, address: c.address, port: c.tlsPort, timeoutMs: 3000, transport: 'tls', secret: 'radsec', tls: c.tls }
    async function check(name, test) {
      failureStage = name
      if (!await test()) throw new Error('TLS_CHECK_FAILED')
      checks.push(name)
    }
    await check('mtls-real-accept', async () => await client.authenticate(config, c.username, c.password) === 'accept')
    await check('mtls-real-reject', async () => await client.authenticate(config, c.username, 'incorrect') === 'reject')
    await check('mtls-hostname-mismatch-refused', async () => {
      try { await client.authenticate({ ...config, tls: { ...c.tls, serverName: 'wrong.example.test' } }, c.username, c.password); return false } catch { return true }
    })
    await check('mtls-unavailable-primary-secondary-accept', async () => await client.authenticate({ ...config, port: 20830,
      secondary: { address: c.address, port: c.tlsPort, serverName: c.tls.serverName } }, c.username, c.password) === 'accept')
    await check('mtls-reject-does-not-failover', async () => {
      events.length = 0
      const result = await client.authenticate({ ...config, secondary: { address: c.address, port: 20830, serverName: c.tls.serverName } }, c.username, 'incorrect')
      return result === 'reject' && events.length === 1
    })
    failureStage = null
  } })
report.tlsChecks = checks
// This worker exercises the transport directly, without AuthService or MFA.
report.nodeAccessLoginIntegrated = false
report.scope = 'real-freeradius-mtls-nodeaccess-transport'
report.tlsObservations = observations
report.tlsFailureStage = failureStage
const directory = fileURLToPath(new URL('../../.tmp/radius-tls/', import.meta.url))
await mkdir(directory, { recursive: true, mode: 0o700 })
await writeFile(`${directory}/${report.runId}.json`, JSON.stringify(report, null, 2), { mode: 0o600 })
return report

}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { RadiusResilientClient } = await import('../../apps/backend/src/modules/auth/radius-resilient-client.ts')
  const report = await runTlsLab({ RadiusClient: RadiusResilientClient })
  process.stdout.write(JSON.stringify(report) + '\n')
  if (!report.passed) process.exitCode = 1
}
