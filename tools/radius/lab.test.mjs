import test from 'node:test'
import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import path from 'node:path'
import { classifyReply, runRadiusLab } from './lab.mjs'

test('requires explicit opt-in before provisioning anything', async () => {
  await assert.rejects(runRadiusLab(), /RADIUS_LAB_OPT_IN_REQUIRED/)
})

test('accepts only one received response with the matching client exit status', () => {
  assert.equal(classifyReply({ status: 0, stdout: 'Received Access-Accept Id 1 from 192.0.2.1:1812\n' }), 'accept')
  assert.equal(classifyReply({ status: 1, stdout: 'Received Access-Reject Id 1 from 192.0.2.1:1812\n' }), 'reject')
  assert.equal(classifyReply({ status: 0, stdout: 'Received Access-Challenge Id 1 from 192.0.2.1:1812\n' }), 'challenge')
  assert.equal(classifyReply({ status: 1, stdout: 'No reply from server for ID 1 socket 3\n' }), 'no_reply')
})

test('rejects misleading attributes, mixed replies, broken tools and output overflow', () => {
  for (const result of [
    { status: 0, stdout: 'Reply-Message = "Received Access-Accept"' },
    { status: 1, stdout: 'Received Access-Accept Id 1\n' },
    { status: 0, stdout: 'Received Access-Accept Id 1\nReceived Access-Reject Id 2\n' },
    { status: 0, stdout: 'Received Access-Accept Id 1\nNo reply from server\n' },
    { status: 0, stdout: 'Received Access-Accept Id 1\n', signal: 'SIGTERM' },
    { status: 0, stdout: 'Received Access-Accept Id 1\n', error: new Error('timeout') },
    { status: 0, stdout: 'Received Access-Accept Id 1\n' + 'x'.repeat(65_536) },
    { status: 125, stderr: 'docker unavailable' },
  ]) assert.equal(classifyReply(result), 'tool_error')
})

test('Docker preflight failure returns a failed report and releases signal listeners', async () => {
  const listeners = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]
  const report = await runRadiusLab({ enabled: true, execute: () => ({ status: 1, stdout: '' }) })
  assert.equal(report.failure, 'DOCKER_UNAVAILABLE')
  assert.equal(report.passed, false)
  assert.equal(report.cleanupVerified, false)
  assert.deepEqual([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')], listeners)
})

function fakeDocker({ createTimeout = false } = {}) {
  let owner, networkRemoved = false, privateDir
  const execute = args => {
    if (args[0] === 'version') return { status: 0, stdout: 'test-docker' }
    if (args[0] === 'image') return { status: 0, stdout: '[]' }
    if (args[0] === 'network' && args[1] === 'create') {
      owner = args[args.indexOf('--label') + 1].split('=')[1]
      return { status: createTimeout ? null : 0, error: createTimeout ? new Error('timeout after creation') : undefined, stdout: '' }
    }
    if (args[0] === 'network' && args[1] === 'inspect') return { status: 0, stdout: JSON.stringify([{ Internal: true, IPAM: { Config: [{ Subnet: '192.0.2.0/24' }] }, Labels: { 'nodeaccess.radius-lab': owner } }]) }
    if (args[0] === 'run') {
      privateDir = path.dirname(args.find(value => value.startsWith('type=bind,src=')).split('src=')[1].split(',')[0])
      return { status: 0, stdout: 'synthetic-container-id' }
    }
    if (args[0] === 'container' && args[1] === 'inspect') return { status: 0, stdout: '{invalid' }
    if (args[0] === 'network' && args[1] === 'rm') { networkRemoved = true; return { status: 0, stdout: '' } }
    if (args[0] === 'ps' || (args[0] === 'network' && args[1] === 'ls')) return { status: 0, stdout: '' }
    throw new Error('Unexpected command in test')
  }
  return { execute, removed: () => networkRemoved, privateDirectory: () => privateDir }
}

test('cleans a labelled network even if creation completed after a client timeout', async () => {
  const fake = fakeDocker({ createTimeout: true })
  const report = await runRadiusLab({ enabled: true, execute: fake.execute })
  assert.equal(report.failure, 'NETWORK_CREATE_FAILED')
  assert.equal(report.passed, false)
  assert.equal(fake.removed(), true)
  assert.equal(report.cleanupVerified, true)
})

test('malformed inspection cannot interrupt remaining cleanup or retain secret files', async () => {
  const fake = fakeDocker()
  const listeners = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]
  const report = await runRadiusLab({ enabled: true, execute: fake.execute })
  assert.equal(report.passed, false)
  assert.equal(report.cleanupVerified, false)
  assert.equal(fake.removed(), true)
  assert.ok(fake.privateDirectory())
  await assert.rejects(access(fake.privateDirectory()), { code: 'ENOENT' })
  assert.deepEqual([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')], listeners)
})
