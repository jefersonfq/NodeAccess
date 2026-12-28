import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { compare, countColors } from './check-colors.mjs'

test('counts fixed colors and ignores names, anchors and gradients by id', () => {
  assert.equal(countColors('color: #fff; background:#1e1e22; border: 1px solid rgba(255, 255, 255, .1)'), 3)
  assert.equal(countColors('color: var(--na-text); :to="/security#security-audit" fill="url(#abc)" rgb(from x r g b)'), 0)
})

test('blocks growth and new files, accepts reduction', () => {
  assert.deepEqual(compare({ 'a.vue': 2, 'b.vue': 1, 'c.vue': 1 }, { 'a.vue': 3, 'b.vue': 1 }), [{ file: 'c.vue', count: 1, allowed: 0 }])
  assert.equal(compare({ 'a.vue': 4 }, { 'a.vue': 3 }).length, 1)
})

test('the command refuses a new fixed color, names the file and never raises the baseline', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'check-colors-')); t.after(() => rmSync(root, { recursive: true, force: true }))
  const put = (file, text) => { const path = join(root, file); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text) }
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('./check-colors.mjs', import.meta.url)), ...args], { cwd: root, encoding: 'utf8' })
  const baseline = () => JSON.parse(readFileSync(join(root, 'tools/design/colors-baseline.json'), 'utf8'))
  mkdirSync(join(root, 'tools/design'), { recursive: true })
  put('apps/frontend/src/views/A.vue', 'color: #fff; border-color: #000'); put('apps/frontend/src/theme/design-tokens.ts', '#123456'); put('apps/frontend/src/views/a.test.ts', '#fff'); put('apps/frontend/src/notes.md', '#fff')
  assert.equal(run('--create').status, 0); assert.deepEqual(baseline(), { 'apps/frontend/src/views/A.vue': 2 })
  assert.notEqual(run('--create').status, 0)
  assert.equal(run().status, 0)
  put('apps/frontend/src/views/B.vue', 'color: #abc')
  const refused = run('--update'); assert.equal(refused.status, 1); assert.match(refused.stderr, /views\/B\.vue: 1 \(permitido: 0\)/); assert.deepEqual(baseline(), { 'apps/frontend/src/views/A.vue': 2 })
  put('apps/frontend/src/views/B.vue', 'color: var(--na-text)'); put('apps/frontend/src/views/A.vue', 'color: #fff')
  assert.equal(run('--update').status, 0); assert.deepEqual(baseline(), { 'apps/frontend/src/views/A.vue': 1 })
})
