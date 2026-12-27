import assert from 'node:assert/strict'
import test from 'node:test'
import { compare, countColors } from './check-colors.mjs'

test('counts fixed colors and ignores names, anchors and gradients by id', () => {
  assert.equal(countColors('color: #fff; background:#1e1e22; border: 1px solid rgba(255, 255, 255, .1)'), 3)
  assert.equal(countColors('color: var(--na-text); :to="/security#security-audit" fill="url(#abc)" rgb(from x r g b)'), 0)
})

test('blocks growth and new files, accepts reduction', () => {
  assert.deepEqual(compare({ 'a.vue': 2, 'b.vue': 1, 'c.vue': 1 }, { 'a.vue': 3, 'b.vue': 1 }), [{ file: 'c.vue', count: 1, allowed: 0 }])
  assert.equal(compare({ 'a.vue': 4 }, { 'a.vue': 3 }).length, 1)
})
