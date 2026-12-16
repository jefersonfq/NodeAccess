import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareFullstackImages } from './fullstack-images.mjs'

const id = 'sha256:' + 'a'.repeat(64)
function fixture({ missing = false, fail, content = id, inspected = id } = {}) {
  const calls = [], available = new Set()
  const execute = async args => {
    calls.push(args)
    if (fail?.(args)) return { code: 1, stdout: '' }
    if (args[0] === 'pull') available.add(args[1])
    if (args[0] === 'image' && args[2] !== '--format' && missing && !available.has(args[2])) return { code: 1, stdout: '' }
    return { code: 0, stdout: args[2] === '--format' ? inspected : '' }
  }
  return { calls, options: { execute, directory: '/private-lab', dependencies: { mysql: 'mysql@' + id }, read: async () => content } }
}
test('fresh daemon pulls pinned dependencies and builds a verified immutable runtime', async () => {
  const { calls, options } = fixture({ missing: true })
  const images = await prepareFullstackImages(options)
  assert.equal(images.runtime, id)
  assert.equal(calls.filter(args => args[0] === 'pull').length, 2)
  assert.ok(calls.filter(args => args[0] === 'pull').every(args => /@sha256:/.test(args[1])))
  assert.deepEqual(calls.find(args => args[0] === 'build'), ['build', '-f', 'docker/backend.Dockerfile', '--target', 'runtime', '--iidfile', '/private-lab/runtime.iid', '.'])
})
test('cached dependencies still rebuild candidate runtime instead of trusting a tag', async () => {
  const { calls, options } = fixture()
  await prepareFullstackImages(options)
  assert.equal(calls.some(args => args[0] === 'pull'), false)
  assert.equal(calls.filter(args => args[0] === 'build').length, 1)
})
test('provisioning failures and invalid runtime evidence fail closed', async () => {
  for (const [input, expected] of [
    [{ missing: true, fail: args => args[0] === 'pull' }, /PULL_FAILED/],
    [{ fail: args => args[0] === 'build' }, /BUILD_FAILED/],
    [{ content: 'runtime:latest' }, /ID_INVALID/],
    [{ inspected: 'sha256:' + 'b'.repeat(64) }, /ID_MISMATCH/],
  ]) await assert.rejects(prepareFullstackImages(fixture(input).options), expected)
  const { options } = fixture()
  await assert.rejects(prepareFullstackImages({ ...options, dependencies: { mysql: 'mysql:latest' } }), /REFERENCE_INVALID/)
  await assert.rejects(prepareFullstackImages({ ...options, read: async () => { throw Error('private details') } }), /ID_MISSING/)
})
