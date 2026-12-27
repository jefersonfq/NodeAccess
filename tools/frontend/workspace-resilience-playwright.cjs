// NA-0234: the same five screens when things go wrong: slow, refused, interrupted, expired and repeated requests.
// Real application, synthetic API. Every fault is declared by the scenario, so any other browser error is a failure.
const assert = require('node:assert/strict')
const { checkLayout, choose, confirmDialog, open, respond, rowMenu, runAll, runReviews, startSession } = require('./workspace-fixture.cjs')

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

/** Fault for the next `times` requests that match: a status, a cut connection (`abort`) and/or a delay before the normal answer. */
function fail(state, match, fault = {}) {
  const entry = { match, times: Infinity, hits: 0, ...fault }
  state.faults = [...(state.faults ?? []), entry]
  return { entry, stop: () => { state.faults = state.faults.filter((item) => item !== entry) } }
}

async function answer(state, route) {
  const request = route.request()
  const name = `${request.method()} ${new URL(request.url()).pathname.replace('/api/v1', '')}`
  const fault = (state.faults ?? []).find((item) => item.hits < item.times && item.match.test(`${name}${new URL(request.url()).search}`))
  if (fault) {
    fault.hits++
    if (fault.delay) await sleep(fault.delay)
    if (fault.abort) return route.abort('internetdisconnected')
    if (fault.status) return route.fulfill({ status: fault.status, contentType: 'application/json', body: JSON.stringify(fault.body ?? { message: undefined }) })
  }
  const body = respond(state, request)
  return route.fulfill({ status: body === undefined ? 503 : 200, contentType: 'application/json', body: JSON.stringify(body ?? null) }).catch(() => { /* the page moved on before a slow answer */ })
}

const toast = (page, text) => page.locator('.n-message').filter({ hasText: text }).first().waitFor()
const problem = (page, kind) => page.locator(`[data-load-problem="${kind}"]`)
const count = (state, call) => state.calls.filter((item) => item === call).length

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
    const slow = fail(state, list, { delay: 700, times: 1 })
    await open(session, path, title)
    await page.locator('.n-spin').first().waitFor()
    assert.equal(await emptyTitle.count(), 0, `${name}: carregando não é vazio`)
    await item(page).waitFor()
    slow.stop()

    const down = fail(state, list, { status: 500 })
    await open(session, path, title)
    await problem(page, 'failed').waitFor()
    assert.equal(await emptyTitle.count(), 0, `${name}: falha não é vazio`)
    await checkLayout(session, `${name}-failed`)
    await problem(page, 'failed').getByRole('button', { name: 'Tentar novamente' }).click()
    await problem(page, 'failed').waitFor()
    down.stop()
    await problem(page, 'failed').getByRole('button', { name: 'Tentar novamente' }).click()
    await item(page).waitFor()
    await problem(page, 'failed').waitFor({ state: 'detached' })

    const cut = fail(state, list, { abort: true })
    await open(session, path, title)
    await problem(page, 'failed').waitFor()
    cut.stop()
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await item(page).waitFor()
    await problem(page, 'failed').waitFor({ state: 'detached' })

    const expired = fail(state, list, { status: 401, times: 1 })
    await open(session, path, title)
    await item(page).waitFor()
    assert.equal(expired.entry.hits, 1)
    assert.equal(new URL(page.url()).pathname, path, `${name}: a sessão é renovada sem sair da tela`)
    expired.stop()
  } }[`lista ${name}`]
}

/** The action went through but the list could not be read again: the old rows stay, with a warning. */
async function expectStale(session, name, item) {
  await problem(session.page, 'stale').waitFor()
  await item.waitFor()
  await session.page.locator('.n-modal').waitFor({ state: 'detached' })
  await checkLayout(session, `${name}-stale`)
}

async function tunnels(session) {
  const { page, state } = session
  await open(session, '/forwardings', 'Túneis SSH')
  const row = page.locator('[data-tunnel-row]').filter({ hasText: 'Banco de produção' })
  const busy = fail(state, /^POST \/tunnels/, { status: 409, body: { message: 'A porta 5432 já está em uso no servidor.' }, times: 1 })
  await row.getByRole('button', { name: 'Abrir', exact: true }).click()
  await toast(page, 'A porta 5432 já está em uso')
  await row.getByText('Fechado', { exact: true }).waitFor()
  busy.stop()
  const slow = fail(state, /^POST \/tunnels/, { delay: 400 })
  await row.getByRole('button', { name: 'Abrir', exact: true }).dblclick()
  await row.getByText('Aberto', { exact: true }).waitFor()
  assert.equal(count(state, 'POST /tunnels'), 1, 'Clique duplo abre um só túnel')
  slow.stop()
  const cut = fail(state, /^DELETE \/tunnels/, { abort: true, times: 1 })
  await row.getByRole('button', { name: 'Encerrar', exact: true }).click()
  await toast(page, 'O servidor não respondeu')
  await row.getByText('Aberto', { exact: true }).waitFor()
  cut.stop()
  const refused = fail(state, /^PATCH \/forwardings/, { status: 403, times: 1 })
  await row.getByRole('switch').click()
  await toast(page, 'Seu acesso não permite esta ação')
  assert.equal(await row.getByRole('switch').getAttribute('aria-checked'), 'false', 'O interruptor não finge que mudou')
  refused.stop()
  const reload = fail(state, /^GET \/forwardings/, { status: 500 })
  await rowMenu(page, 'Banco de produção', 'Editar')
  await page.locator('.n-modal').getByRole('button', { name: 'Salvar', exact: true }).click()
  await expectStale(session, 'tunnels', row)
  reload.stop()
  await problem(page, 'stale').getByRole('button').click()
  await problem(page, 'stale').waitFor({ state: 'detached' })
}

async function links(session) {
  const { page, state } = session
  await open(session, '/links', 'Links')
  const card = page.locator('[data-link-card]').filter({ hasText: 'Grafana' })
  await card.waitFor()
  state.catalog.push({ ...state.catalog[0], link: { ...state.catalog[0].link, id: 3, label: 'Recém-criado', urlTemplate: 'https://novo.example.test/' } })
  await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await page.locator('[data-link-card]').filter({ hasText: 'Recém-criado' }).waitFor()
  const reload = fail(state, /^GET \/hosts\/associated-links/, { status: 503 })
  await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expectStale(session, 'links', card)
  reload.stop()
  // The server came back: the product notices by itself.
  await problem(page, 'stale').waitFor({ state: 'detached' })
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('denied')) })
  await rowMenu(page, 'Grafana', 'Copiar endereço')
  await toast(page, 'Não foi possível copiar')
  const half = fail(state, /^GET \/shared-sessions/, { status: 500 })
  await open(session, '/links', 'Links')
  await page.locator('[data-segment="temporary"]').click()
  await problem(page, 'failed').waitFor()
  half.stop()
  await problem(page, 'failed').getByRole('button').click()
  const row = page.locator('[data-temporary-link]')
  const refused = fail(state, /^DELETE \/host-links/, { status: 403, times: 1 })
  await rowMenu(page, 'Uso único, web-prod-01', 'Revogar')
  await confirmDialog(page, 'Revogar')
  await toast(page, 'Seu acesso não permite esta ação')
  await row.getByText('Ativo', { exact: true }).waitFor()
  refused.stop()
  const history = fail(state, /^GET \/logs/, { status: 500 })
  await row.getByRole('button', { name: 'web-prod-01', exact: true }).click()
  await page.locator('.n-modal').getByText('Não foi possível carregar o histórico').waitFor()
  history.stop()
  await page.keyboard.press('Escape')
  await page.locator('.n-modal').waitFor({ state: 'detached' })
}

async function snippets(session) {
  const { page, state } = session
  await open(session, '/snippets', 'Snippets')
  const card = (name) => page.locator('article').filter({ hasText: name })
  await card('Uso de disco').waitFor()
  const modal = page.locator('.n-modal')
  const failSave = fail(state, /^POST \/snippets$/, { status: 500, times: 1 })
  await page.locator('[data-snippets-new]').click()
  await modal.getByPlaceholder(/nome/i).first().fill('Memória livre')
  await modal.locator('textarea').last().fill('free -h')
  await modal.getByRole('button', { name: /^(Salvar|Criar)/ }).click()
  await toast(page, 'Erro ao salvar snippet')
  assert.equal(await modal.locator('textarea').last().inputValue(), 'free -h', 'O que foi digitado continua no formulário')
  failSave.stop()
  await page.reload()
  await card('Uso de disco').waitFor()
  await choose(page, page.locator('[data-snippets-more]'), 'Novo grupo')
  await page.getByPlaceholder('Nome do grupo').fill('Plantão')
  const duplicate = fail(state, /^POST \/snippet-groups/, { status: 409, body: { code: 'SNIPPET_GROUP_DUPLICATE' }, times: 1 })
  await modal.getByRole('button', { name: /^(Salvar|Criar)/ }).click()
  await toast(page, 'Já existe um grupo com este nome')
  assert.equal(await page.getByPlaceholder('Nome do grupo').inputValue(), 'Plantão')
  duplicate.stop()
  const slow = fail(state, /^POST \/snippet-groups/, { delay: 400 })
  await modal.getByRole('button', { name: /^(Salvar|Criar)/ }).dblclick()
  await modal.waitFor({ state: 'detached' })
  assert.equal(count(state, 'POST /snippet-groups'), 1, 'Clique duplo cria um só grupo')
  slow.stop()
  const gone = fail(state, /^DELETE \/snippets/, { status: 404, times: 1 })
  state.snippets = state.snippets.filter((item) => item.name !== 'Status do nginx')
  await rowMenu(page, 'Status do nginx', 'Excluir')
  await confirmDialog(page, 'Excluir')
  await toast(page, 'Este item não existe mais')
  await card('Status do nginx').waitFor({ state: 'detached' })
  gone.stop()
  const groupsDown = fail(state, /^GET \/snippet-groups/, { status: 500 })
  await page.reload()
  await page.getByText('Parte dos dados auxiliares não pôde ser carregada').waitFor()
  await card('Uso de disco').waitFor()
  groupsDown.stop()
}

async function agents(session) {
  const { page, state } = session
  const row = (name) => page.locator('[data-agent-row]').filter({ hasText: name })
  const downloads = fail(state, /^GET \/agents\/downloads/, { status: 500 })
  await open(session, '/agents', 'Agentes')
  await row('Notebook da Ana').waitFor()
  assert.equal(await problem(page, 'failed').count(), 0, 'Sem instaladores a lista continua')
  downloads.stop()
  const poll = fail(state, /^GET \/agents(\?|$)/, { status: 500 })
  await expectStale(session, 'agents', row('Notebook da Ana'))
  poll.stop()
  await problem(page, 'stale').waitFor({ state: 'detached' })
  const impact = fail(state, /impact/, { status: 500, times: 1 })
  await rowMenu(page, 'Notebook da Ana', 'Revogar')
  await toast(page, 'Erro ao revogar agente')
  assert.equal(await page.locator('.n-dialog').count(), 0, 'Sem conhecer o impacto, não se oferece revogar')
  impact.stop()
  const cut = fail(state, /^DELETE \/agents\/1/, { abort: true, times: 1 })
  await rowMenu(page, 'Notebook da Ana', 'Revogar')
  await confirmDialog(page, 'Revogar')
  await toast(page, 'O servidor não respondeu')
  await row('Notebook da Ana').getByText('Online', { exact: true }).waitFor()
  cut.stop()
  state.agents[0].online = false
  state.agents[0].lastDisconnectReason = 'heartbeat timeout'
  await toast(page, 'O agente deixou de responder')
  await row('Notebook da Ana').getByText('Offline', { exact: true }).waitFor()
  state.agents[0].online = true
  await row('Notebook da Ana').getByText('Online', { exact: true }).waitFor()
}

async function files(session) {
  const { page, state } = session
  const row = (name) => page.locator('tbody tr').filter({ hasText: name })
  state.files['/lenta'] = [{ ...state.files['/'][1], name: 'antigo.txt', path: '/lenta/antigo.txt' }]
  state.files['/'].push({ ...state.files['/'][0], name: 'lenta', path: '/lenta' })
  await open(session, '/files/1', 'Arquivos de web-prod-01')
  await row('notas.txt').waitFor()
  const refresh = fail(state, /list\?path=%2F$/, { delay: 600, times: 1 })
  await page.locator('[data-sftp-refresh]').click()
  await sleep(150)
  assert.equal(await row('notas.txt').count(), 1, 'Atualizar a mesma pasta não apaga a lista')
  refresh.stop()
  await sleep(700)
  const denied = fail(state, /list\?path=%2Fbackup/, { status: 403, body: { message: 'Permissão negada nesta pasta.' } })
  await row('backup').dblclick()
  await page.getByText('Permissão negada nesta pasta.').waitFor()
  assert.equal(await row('notas.txt').count(), 0, 'Arquivos de outra pasta não ficam sob o caminho negado')
  await checkLayout(session, 'files-denied')
  denied.stop()
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await page.getByRole('heading', { name: 'Pasta vazia' }).waitFor()
  await page.getByRole('button', { name: 'Subir diretório' }).click()
  await row('notas.txt').waitFor()
  const rename = fail(state, /rename/, { status: 409, body: { message: 'Já existe um arquivo com este nome.' }, times: 1 })
  await rowMenu(page, 'notas.txt', 'Renomear')
  await page.getByLabel('Novo nome').fill('fotos.zip')
  await page.locator('.n-modal').getByRole('button', { name: 'Renomear', exact: true }).click()
  await toast(page, 'Já existe um arquivo com este nome')
  assert.equal(await page.getByLabel('Novo nome').inputValue(), 'fotos.zip', 'O diálogo espera a correção')
  await page.keyboard.press('Escape')
  await page.locator('.n-modal').waitFor({ state: 'detached' })
  rename.stop()
  const slow = fail(state, /mkdir/, { delay: 400 })
  await choose(page, page.locator('[data-sftp-create]'), 'Nova pasta')
  await page.getByLabel('Nome da pasta').fill('novidades')
  await page.getByRole('button', { name: 'Criar', exact: true }).dblclick()
  await row('novidades').waitFor()
  assert.equal(state.calls.filter((call) => call.endsWith('/mkdir')).length, 1, 'Clique duplo cria uma só pasta')
  slow.stop()
  const late = fail(state, /list\?path=%2Flenta/, { delay: 900 })
  await row('lenta').dblclick()
  await page.getByRole('button', { name: 'Subir diretório' }).click()
  await row('notas.txt').waitFor()
  await sleep(1000)
  assert.equal(await row('antigo.txt').count(), 0, 'Uma resposta atrasada não troca a pasta aberta')
  late.stop()
}

/** Only the faults of the scenarios may appear in the console and in the network log. */
function onlyDeclaredFaults(session) {
  const expected = /Failed to load resource|ERR_INTERNET_DISCONNECTED/
  assert.deepEqual(session.problems.filter((entry) => !expected.test(entry)), [], 'O navegador relatou problemas além das falhas simuladas')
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

const review = (theme, width, reviews, locale) => async (browser) =>
  runReviews(await startSession(browser, { theme, width, locale, answer }), [...reviews, onlyDeclaredFaults])

runAll([
  review('dark', 1366, LISTS.map(reviewList)),
  review('light', 390, [tunnels, links]),
  review('light', 1366, [snippets, agents, files]),
  review('dark', 390, [files, snippets]),
  review('light', 1280, [agentsInEnglish], 'en'),
], 'Erros e instabilidade nas cinco telas: aprovados').catch((error) => { console.error(error); process.exit(1) })
