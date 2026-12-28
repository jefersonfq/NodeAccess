// NA-0234: the lists of the work screens when the server is slow, fails, is cut off or the session expires.
// Real application, synthetic API.
const assert = require('node:assert/strict')
const { checkLayout, open, runAll } = require('./workspace-fixture.cjs')
const { fail, problem, review, sent } = require('./workspace-faults.cjs')

/** What every list promises: it waits without lying, says when it failed, keeps the last data and recovers by itself. */
const LISTS = [
  { name: 'tunnels', path: '/forwardings', title: 'Túneis SSH', list: /^GET \/forwardings/, empty: 'Nenhum túnel ainda', item: (page) => page.locator('[data-tunnel-row]').filter({ hasText: 'Banco de produção' }) },
  { name: 'links', path: '/links', title: 'Links', list: /^GET \/hosts\/associated-links/, empty: 'Nenhum atalho ainda', item: (page) => page.locator('[data-link-card]').filter({ hasText: 'Grafana' }) },
  { name: 'snippets', path: '/snippets', title: 'Snippets', list: /^GET \/snippets/, empty: 'Nenhum snippet ainda', item: (page) => page.locator('article').filter({ hasText: 'Uso de disco' }) },
  { name: 'agents', path: '/agents', title: 'Agentes', list: /^GET \/agents(\?|$)/, empty: 'Nenhum agente ainda', item: (page) => page.locator('[data-agent-row]').filter({ hasText: 'Gateway SP' }) },
]

function reviewList({ name, path, title, list, empty, item }) {
  return { [`lista ${name}`]: async (session) => {
    const { page, state } = session
    const emptyTitle = page.getByRole('heading', { name: empty })
    // One visit: the session expires, is renewed, and the repeated request is slow and then fails.
    const expired = fail(state, list, { status: 401, times: 1 })
    const slow = fail(state, list, { hold: true, status: 500, times: 1 })
    const down = fail(state, list, { status: 500 })
    await open(session, path, title)
    await sent(slow)
    assert.equal(expired.entry.hits, 1)
    assert.equal(new URL(page.url()).pathname, path, `${name}: a sessão é renovada sem sair da tela`)
    await page.locator('.n-spin').first().waitFor()
    assert.equal(await emptyTitle.count(), 0, `${name}: carregando não é vazio`)
    assert.equal(await problem(page, 'failed').count(), 0, `${name}: carregando não é falha`)
    slow.stop()
    await problem(page, 'failed').waitFor()
    assert.equal(await emptyTitle.count(), 0, `${name}: falha não é vazio`)
    await checkLayout(session, `${name}-failed`)
    const before = down.entry.hits
    await problem(page, 'failed').getByRole('button', { name: 'Tentar novamente' }).click()
    await sent(down, before + 1)
    await problem(page, 'failed').waitFor()
    down.stop()
    await problem(page, 'failed').getByRole('button', { name: 'Tentar novamente' }).click()
    await item(page).waitFor()
    await problem(page, 'failed').waitFor({ state: 'detached' })
    expired.stop()

    const cut = fail(state, list, { abort: true })
    await open(session, path, title)
    await problem(page, 'failed').waitFor()
    cut.stop()
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await item(page).waitFor()
    await problem(page, 'failed').waitFor({ state: 'detached' })
  } }[`lista ${name}`]
}

async function agentsInEnglish(session) {
  const { page, state } = session
  state.agents[0].online = false
  state.agents[0].lastDisconnectReason = 'heartbeat timeout'
  await open(session, '/agents', 'Agents')
  const row = (name) => page.locator('[data-agent-row]').filter({ hasText: name })
  await row('Notebook da Ana').getByRole('button', { name: 'View details' }).click()
  await page.getByText('The agent stopped responding.').waitFor()
  await row('Gateway SP').getByRole('button', { name: 'View details' }).click()
  await page.getByText('Guided diagnosis').waitFor()
  await row('Gateway SP').getByRole('button', { name: 'View usage and impact' }).click()
  await page.getByText('Revoking may interrupt sessions').waitFor()
  const text = await page.locator('#app').innerText()
  const left = text.split('\n').filter((line) => /[ãõçáéíóúâêô]/i.test(line) && !/Ana|Souza/.test(line))
  assert.deepEqual(left, [], 'Nenhum texto em português na tela em inglês')
  await checkLayout(session, 'agents-en')
}

runAll([
  review('dark', 1366, LISTS.map(reviewList)),
  review('light', 1280, [agentsInEnglish], 'en'),
], 'Listas lentas, com falha e recuperadas: aprovadas').catch((error) => { console.error(error); process.exit(1) })
