const test = require('node:test')
const assert = require('node:assert/strict')
const { safeRoute, safeReadiness, moduleResponse, pageErrorCategory } = require('./frontend-diagnostics.cjs')
test('diagnostics exclude credentials, query, fragments and arbitrary paths', () => {
  assert.equal(safeRoute('https://user:private@localhost/vault?token=private#private'), '/vault')
  assert.equal(safeRoute('https://localhost/private-value'), 'other')
  assert.equal(safeRoute('private-value'), 'unavailable')
  assert.deepEqual(moduleResponse('https://localhost/src/private-value.ts?token=private', 503), { category: 'source-module', status: 503 })
  assert.deepEqual(moduleResponse('https://user:private@localhost/api/v1/private-value?token=private#private', 401), { category: 'api', status: 401 })
  assert.equal(moduleResponse('https://localhost/src/a.ts', 'private'), null)
  assert.equal(moduleResponse('https://localhost/src/a.ts', 999), null)
})
test('readiness projects only boolean state and known document states', () => {
  assert.deepEqual(safeReadiness({ readyState: 'complete', appMounted: true, panelPresent: true, panelVisible: false, body: 'private' }),
    { readyState: 'complete', appMounted: true, panelPresent: true, panelVisible: false })
  assert.deepEqual(safeReadiness({ readyState: 'private', appMounted: 'private' }),
    { readyState: 'unavailable', appMounted: false, panelPresent: false, panelVisible: false })
  assert.deepEqual(moduleResponse('https://localhost/node_modules/.vite/deps/a.js?secret=x', 200), { category: 'optimized-dependency', status: 200 })
  assert.deepEqual(moduleResponse('https://localhost/@vite/client', 200), { category: 'vite-client', status: 200 })
})

test('page errors expose only allowlisted names, never messages or stacks', () => {
  for (const name of ['TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'Error']) {
    assert.equal(pageErrorCategory({ name, message: 'private', stack: 'private' }), name)
  }
  assert.equal(pageErrorCategory({ name: 'private', message: 'private' }), 'other')
  assert.equal(pageErrorCategory(null), 'other')
})
