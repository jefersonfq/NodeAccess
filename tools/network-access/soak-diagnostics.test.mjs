import test from 'node:test'
import assert from 'node:assert/strict'
import { createSoakDiagnostics, sanitizeSoakDiagnostic, parseSoakDiagnostic } from './soak-diagnostics.mjs'
const prefix = 'TLS_SOAK_DIAGNOSTIC '
test('timing captures completed rejection and active calls without arguments, preserving this and error', async () => {
  let now = 0, finish
  const output = [], original = new Error('secret'), target = {
    device(arg) { assert.equal(this, target); assert.equal(arg, 'secret'); return new Promise(resolve => { finish = resolve }) },
    async authorize() { throw original },
  }
  const observer = createSoakDiagnostics({ now: () => now, emit: line => output.push(line) }), wrapped = observer.wrap(target)
  const active = wrapped.device('secret')
  now = 205
  await assert.rejects(wrapped.authorize(), error => error === original)
  assert.throws(() => observer.check(() => { throw original }, { reason: 'HEALTHY_REQUEST', phase: 'baseline', errorType: 'EOFError', expectedAllowed: true, actualValid: false }), error => error === original)
  observer.report({ counters: { requests: 1 }, secret: 'secret' })
  const value = parseSoakDiagnostic(output[0])
  assert.deepEqual(value.timings.device, { completed: 0, active: 1, maxMs: 0, activeMaxMs: 205 })
  assert.equal(value.timings.authorize.completed, 1)
  assert.equal(value.reason, 'HEALTHY_REQUEST')
  assert.equal(value.expectedAllowed, true)
  assert.equal(value.actualValid, false)
  assert.equal(output[0].includes('secret'), false)
  finish(7); assert.equal(await active, 7)
  observer.report({}); assert.equal(output.length, 1)
})
test('diagnostic failure cannot replace original error or bypass caller cleanup', () => {
  for (const mode of ['snapshot', 'emit']) {
    let cleanup = false
    const original = new Error('secret'), observer = createSoakDiagnostics({ emit: () => { throw Error('secret') } })
    assert.throws(() => {
      try { observer.check(() => { throw original }, { reason: 'DRAIN' }) }
      catch (error) { observer.report(() => { if (mode === 'snapshot') throw Error('secret'); return {} }); throw error }
      finally { cleanup = true }
    }, error => error === original)
    assert.equal(cleanup, true)
  }
})
test('parser bounds JSON and redacts unknown fields/types without coercion', () => {
  for (const value of [null, [], 'secret', {}, { schemaVersion: 2 }]) assert.equal(sanitizeSoakDiagnostic(value), undefined)
  const safe = sanitizeSoakDiagnostic({ schemaVersion: 1, reason: 'secret', phase: 'secret', errorType: 'secret',
    actualValid: 'true', eventLoopMaxMs: Infinity, eventLoopP95Ms: -1, counters: { requests: 1000001, errors: 1.5, timeouts: 0 },
    timings: { device: { completed: -1, active: '1', maxMs: 3600001, activeMaxMs: 0 }, secret: { secret: 'secret' } } })
  assert.deepEqual(safe, { schemaVersion: 1, reason: 'UNKNOWN', phase: 'UNKNOWN', errorType: 'UNKNOWN',
    counters: { timeouts: 0 }, timings: { device: { activeMaxMs: 0 } } })
  for (const log of [null, prefix + '{', 'x'.repeat(65537), prefix + JSON.stringify({ schemaVersion: 1, extra: 'x'.repeat(4096) })]) assert.equal(parseSoakDiagnostic(log), undefined)
  assert.equal(parseSoakDiagnostic('prefix\n' + prefix + '{"schemaVersion":1,"reason":"OTHER"}').reason, 'OTHER')
})
test('success remains silent, properties and method results preserved; bounded active state', async () => {
  const output = [], observer = createSoakDiagnostics({ now: () => 4000000, emit: line => output.push(line) })
  const wrapped = observer.wrap({ field: 3, event: async () => 8 })
  assert.equal(wrapped.field, 3); assert.equal(await wrapped.event(), 8)
  assert.equal(observer.check(() => 9, {}), 9); assert.deepEqual(output, [])
  let finish; const pending = new Promise(resolve => { finish = resolve })
  const many = observer.wrap({ device: () => pending })
  const calls = Array.from({ length: 70 }, () => many.device())
  observer.report({ phase: 'recovery', eventLoopMaxMs: 12, eventLoopP95Ms: 10, pythonCoverage: true, nodeCoverage: false })
  assert.equal(parseSoakDiagnostic(output[0]).timings.device.active, 64)
  finish(); await Promise.all(calls)
})


test('actual soak failure emits bounded active timings and closes runtime without replacing assertion', async t => {
  const { spawnSync } = await import('node:child_process')
  const { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } = await import('node:fs')
  const { join } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const temporary = fileURLToPath(new URL('../../.tmp/', import.meta.url))
  mkdirSync(temporary, { recursive: true })
  const fixture = mkdtempSync(join(temporary, 'soak-diagnostic-contract-'))
  t.after(() => rmSync(fixture, { recursive: true, force: true }))
  mkdirSync(join(fixture, 'tools/network-access'), { recursive: true })
  mkdirSync(join(fixture, 'apps/backend/dist/modules/network-access'), { recursive: true })
  for (const source of ['soak.mjs', 'soak-diagnostics.mjs']) {
    copyFileSync(new URL(source, import.meta.url), join(fixture, 'tools/network-access', source))
    assert.deepEqual(readFileSync(join(fixture, 'tools/network-access', source)), readFileSync(new URL(source, import.meta.url)))
  }
  writeFileSync(join(fixture, 'package.json'), '{"type":"module"}')
  // mock.module resolves the target before substituting it. Never depend on a concurrent backend build.
  writeFileSync(join(fixture, 'apps/backend/dist/modules/network-access/tacacs-server.js'),
    "export function createTacacsServer(){throw Error('Runtime mock was not installed')}")
  const result = spawnSync(process.execPath, ['--experimental-test-module-mocks', '--input-type=module'], {
    cwd: fixture,
    encoding: 'utf8',
    input: `
import { mock } from 'node:test'
import assert from 'node:assert/strict'
let backend, closed=false, complete, original
const messages=[]
console.error=line=>{if(typeof line==='string'&&line.startsWith('TLS_SOAK_DIAGNOSTIC '))messages.push(line)}
mock.module('./apps/backend/dist/modules/network-access/tacacs-server.js',{namedExports:{createTacacsServer(service){
 backend=service
 return {server:{listen(_port,_host,ready){ready()},address(){return {port:1}}},snapshot(){return {requests:1,pendingOperations:1}},stats:{},async close(){closed=true;complete()}}
}}})
const {runSoak}=await import('./tools/network-access/soak.mjs')
const {parseSoakDiagnostic}=await import('./tools/network-access/soak-diagnostics.mjs')
const service={device:()=>new Promise(resolve=>{complete=resolve})}
try {await runSoak({service,tlsMaterial:{},probe:async()=>{void backend.device('private-secret');return {valid:false,unavailable:true,errorType:'EOFError'}}})}
catch(error){original=error}
assert.equal(original?.code,'ERR_ASSERTION')
assert.equal(closed,true)
assert.equal(messages.length,1)
const safe=parseSoakDiagnostic(messages[0])
assert.equal(safe.reason,'HEALTHY_REQUEST')
assert.equal(safe.phase,'baseline')
assert.ok(safe.timings.device.active >= 1 && safe.timings.device.active <= 64)
assert.equal(safe.actualValid,false)
assert.equal(messages[0].includes('private-secret'),false)
console.log('SOAK_DIAGNOSTIC_FAILURE_PATH_PASS')
`,
  })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /SOAK_DIAGNOSTIC_FAILURE_PATH_PASS/)
})
