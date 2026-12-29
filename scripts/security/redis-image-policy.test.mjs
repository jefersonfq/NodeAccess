import { createHash } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { redisImageEvidence, reviewedRedisFinding, verifyRedisBuild } from './redis-image-policy.mjs'

const policy = JSON.parse(readFileSync(new URL('../../security/redis-image-triage.json', import.meta.url)))
const tag = 'nodeaccess-redis:8.2.13-1'
const id = 'sha256:' + '3'.repeat(64)
const layers = ['sha256:' + 'a'.repeat(64)]
const config = Buffer.from(JSON.stringify({ rootfs: { diff_ids: layers } }))
const target = { userInput: id, imageID: 'sha256:' + createHash('sha256').update(config).digest('hex'), config: config.toString('base64') }
const report = { source: { target } }
const distro = { name: 'alpine', version: '3.22.8' }
const ok = () => '"PONG"\n[]\n[null,null,null,null,null]\n'
const issue = 'CVE-2026-156562'
const cpes = ['redis', 'redislabs'].map(vendor => `cpe:2.3:a:${vendor}:redis:8.2.13:*:*:*:*:*:*:*`)
const path = '/usr/local/bin/redis-server'
const match = {
  artifact: { name: 'redis', version: '8.2.13', type: 'binary', locations: [{ path, accessPath: path }], cpes },
  vulnerability: { id: issue, severity: 'High', dataSource: 'https://nvd.nist.gov/vuln/detail/' + issue,
    namespace: 'nvd:cpe', fix: { versions: [], state: '' } },
  matchDetails: cpes.map(cpe => ({ type: 'cpe-match', matcher: 'stock-matcher', found: { vulnerabilityID: issue },
    searchedBy: { cpes: [cpe] } })),
}
const proof = redisImageEvidence(tag, id, report, args => args[0] === 'image' ? JSON.stringify(layers) : ok())
const when = new Date('2026-12-29T12:00:00Z')
test('Redis proof runs the scanned ID in isolation and rejects missing evidence', () => {
  assert.equal(redisImageEvidence('other', id, report, ok), null)
  assert.throws(() => redisImageEvidence(tag, id, {}, ok), /identity/)
  assert.throws(() => redisImageEvidence(tag, id, report, () => '[]'), /filesystem/)
  assert.throws(() => redisImageEvidence(tag, id, { source: { target: { ...target, imageID: id } } }, ok), /digest/)
  assert.throws(() => verifyRedisBuild(tag, ok), /Invalid/)
  const result = verifyRedisBuild(id, args => {
    for (const value of [id, '--read-only', '--network', 'none', '--cap-drop=ALL']) assert.ok(args.includes(value))
    assert.ok(!args.includes('-v'))
    return ok()
  })
  assert.deepEqual(result, { imageId: id, vectorSetsAbsent: true })
  for (const invalid of ['', '"PONG"', ok().replace('[]', '[{"name":"vectorset"}]'),
    ok().replace('null', '["vadd"]'), ok().replace('PONG', 'ERR'), ok() + 'null']) {
    assert.throws(() => verifyRedisBuild(id, () => invalid))
  }
  assert.throws(() => verifyRedisBuild(id, () => { throw new Error('unavailable') }), /unavailable/)
})

test('only the exact binary with a verified omission is eligible before expiry', () => {
  function check(options = {}) {
    const args = { tag, distro, match, policy, proof, when, ...options }
    return reviewedRedisFinding(args.tag, args.distro, args.match, args.policy, args.proof, args.when)
  }
  assert.deepEqual(check(), { reason: policy.reason })
  for (const override of [{ proof: null }, { proof: { vectorSetsAbsent: false } }, { tag: 'nodeaccess-redis:8.2.10-1' },
    { distro: { ...distro, version: '3.22.9' } }, { when: new Date(policy.expiresAt) },
    { when: new Date(0) }, { policy: { ...policy, expiresAt: 'invalid' } }]) assert.equal(check(override), null)
  for (const [field, mutations] of [
    ['artifact', { name: 'other', type: 'apk', version: '8.2.14', cpes: [], locations: [{ path, accessPath: '/other' }] }],
    ['vulnerability', { id: 'other', namespace: 'other', severity: 'Critical', dataSource: 'other', fix: { versions: ['8.2.14'], state: 'fixed' } }],
  ]) {
    for (const [key, value] of Object.entries(mutations)) {
      assert.equal(check({ match: { ...match, [field]: { ...match[field], [key]: value } } }), null)
    }
  }
  assert.equal(check({ match: { ...match, matchDetails: [] } }), null)
  assert.equal(check({ match: { ...match, matchDetails: [match.matchDetails[0], match.matchDetails[0]] } }), null)
})
