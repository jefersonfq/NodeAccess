// NA-0234: faults of the synthetic API shared by the reviews of lists and actions.
// Every fault is declared by the scenario, so any other browser error is a failure.
const assert = require('node:assert/strict')
const { respond, runReviews, startSession } = require('./workspace-fixture.cjs')

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

/** Fault for the next `times` requests that match: a status, a cut connection (`abort`) or an answer held until `stop`. */
function fail(state, match, fault = {}) {
  let release
  const entry = { match, times: Infinity, hits: 0, released: new Promise((resolve) => { release = resolve }), ...fault }
  state.faults = [...(state.faults ?? []), entry]
  return { entry, stop: () => { state.faults = state.faults.filter((item) => item !== entry); release() } }
}

/** Waits until the application sent the held request, so the result does not depend on the speed of the machine. */
async function sent({ entry }, times = 1) {
  const limit = Date.now() + 30_000
  while (entry.hits < times) {
    assert.ok(Date.now() < limit, `Pedido não enviado: ${entry.match}`)
    await sleep(20)
  }
}

async function answer(state, route) {
  const request = route.request()
  const name = `${request.method()} ${new URL(request.url()).pathname.replace('/api/v1', '')}`
  const fault = (state.faults ?? []).find((item) => item.hits < item.times && item.match.test(`${name}${new URL(request.url()).search}`))
  if (fault) {
    fault.hits++
    if (fault.hold) await fault.released
    if (fault.abort) return route.abort('internetdisconnected')
    if (fault.status) return route.fulfill({ status: fault.status, contentType: 'application/json', body: JSON.stringify(fault.body ?? { message: undefined }) })
  }
  const body = respond(state, request)
  return route.fulfill({ status: body === undefined ? 503 : 200, contentType: 'application/json', body: JSON.stringify(body ?? null) }).catch(() => { /* the page moved on before a slow answer */ })
}

const toast = (page, text) => page.locator('.n-message').filter({ hasText: text }).first().waitFor()
const problem = (page, kind) => page.locator(`[data-load-problem="${kind}"]`)
const count = (state, call) => state.calls.filter((item) => item === call).length

/** Only the faults of the scenarios may appear in the console and in the network log. */
function onlyDeclaredFaults(session) {
  const expected = /Failed to load resource|ERR_INTERNET_DISCONNECTED/
  assert.deepEqual(session.problems.filter((entry) => !expected.test(entry)), [], 'O navegador relatou problemas além das falhas simuladas')
}

const review = (theme, width, reviews, locale) => async (browser) =>
  runReviews(await startSession(browser, { theme, width, locale, answer }), [...reviews, onlyDeclaredFaults])

module.exports = { count, fail, problem, review, sent, sleep, toast }
