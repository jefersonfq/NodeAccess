import test from 'node:test'
import assert from 'node:assert/strict'
import { browserControls, browserFailureCategory, safeHttpStatus } from './browser-case-helpers.mjs'

test('failure diagnostics expose only fixed categories and valid numeric HTTP statuses', () => {
  for (const [error, expected] of [
    [new Error('CHECK_FAILED'), 'ASSERTION_FAILED'], [new Error('DEADLINE'), 'CASE_DEADLINE'],
    [Object.assign(new Error('private credential and URL'), { name: 'TimeoutError' }), 'OPERATION_TIMEOUT'],
    [Object.assign(new Error('private token'), { name: 'AbortError' }), 'OPERATION_ABORTED'],
    [new Error('private password'), 'BROWSER_OPERATION_FAILED'], [null, 'BROWSER_OPERATION_FAILED'],
  ]) assert.equal(browserFailureCategory(error), expected)
  for (const status of [200, 401, 503]) assert.equal(safeHttpStatus(status), status)
  for (const value of [99, 600, 200.5, '401', 'private token', null]) assert.equal(safeHttpStatus(value), undefined)
})

test('save diagnostics identify click, confirmation and rejected PUT without weakening assertions', async () => {
  const steps = [], clicks = []
  const page = {
    waitForResponse: () => Promise.resolve({ status: () => 403, json: () => { throw Error('must not consume rejected body') } }),
    getByTestId: () => ({ getByRole: () => ({ click: async () => { clicks.push('save') } }) }),
    getByRole: () => ({ click: async () => { clicks.push('confirm') } }),
  }
  await assert.rejects(browserControls({}, page).save(true, (...event) => steps.push(event)), /CHECK_FAILED/)
  assert.deepEqual(clicks, ['save', 'confirm'])
  assert.deepEqual(steps, [['click'], ['confirm'], ['put'], ['put', 403]])
})
