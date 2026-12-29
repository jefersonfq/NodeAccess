#!/usr/bin/env node
/* NA-0234: page widths and element position, from a phone to a wide monitor, with long names. Synthetic API only. */
const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { artifactPath } = require('../shared/private-artifacts.cjs')
const { inspectLayout } = require('./layout-checks.cjs')
const { FRONTEND, respond, runAll, startSession } = require('./workspace-fixture.cjs')

const WIDTHS = [360, 390, 640, 768, 1024, 1280, 1366, 1440, 1920, 2560]
const now = new Date().toISOString()
const LONG = 'servidor-principal-banco-de-dados-financeiro-sao-paulo-replica-02'
const permissions = { view: true, connect: true, edit: true, admin: true }
const host = (id, name, extra = {}) => ({
  id, tenantId: 7, name, ip: `host-${id}.example.test`, description: null, port: 22, accessProtocol: 'ssh', operatingSystem: 'ubuntu', sshUser: 'ops', authType: 'password',
  connectionMode: 'direct', scope: 'global', ownerId: null, groupId: null, folderId: null, bastionId: null, pemKeyId: null, effectiveBastionId: null, effectiveBastionName: null,
  effectiveBastionSource: 'none', inventoryParentId: null, inventoryParentName: null, tags: [], associatedLinks: [], accessPermissions: permissions, createdAt: now, updatedAt: now, ...extra,
})
const tags = ['Produção', 'Financeiro', 'Backup diário', 'São Paulo'].map((name, index) => ({ id: index + 1, tenantId: 7, name, color: '#ef4444' }))
const hosts = [host(21, 'web-prod-01', { tags }), host(22, LONG, { tags, authType: 'pem_password' }), host(23, 'win-financeiro', { port: 3389, accessProtocol: 'rdp', operatingSystem: 'windows_server' }), host(24, 'filial-sul', { connectionMode: 'agent_tenant' })]
const group = { id: 3, tenantId: 7, name: 'Operação de infraestrutura e plantão noturno', description: 'Equipe que responde pelos servidores fora do horário comercial', createdAt: now }
const user = { id: 1, tenantId: 7, name: 'Ana Carolina de Albuquerque Souza', email: 'ana.carolina.de.albuquerque.souza@empresa.example.test', role: 'admin', active: true, canManageHosts: true, groupIds: [3] }
const bastion = { id: 5, name: LONG, ip: 'ponte.example.test', port: 22, sshUser: 'ops', authType: 'pem', pemKeySource: 'registered', sourceType: 'host', sourceHostId: 9, usage: { directHostCount: 1, inheritedHostCount: 0, groupCount: 2 } }
const summary = { activeSessions: 0, totalSessionsLast30Days: 0, uniqueHostsLast30Days: 0, totalSnippetExecutionsLast30Days: 0, totalSshTunnelsLast30Days: 0, sharedSessionsOwnedLast30Days: 0, sharedSessionsParticipatedLast30Days: 0, topHostsLast30Days: [], topSnippetsLast30Days: [], topSshTunnelsLast30Days: [], weeklyActivityLast4Weeks: [] }
const page = (data) => ({ data, total: data.length, page: 1, limit: 40, totalPages: 1 })
const ANSWERS = {
  '/hosts': page(hosts),
  '/hosts/sidebar-bootstrap': { summary: { all: 4, global: 4, unfiled: 4, maxHosts: 50, folders: {}, groups: {}, tags: {} }, folders: [], groups: [], tags: [] },
  '/groups/paginated': page([group]), '/groups': [group], '/bastions': [bastion], '/users': page([user]), '/session-audit': page([]),
  '/agents/status': { online: false, userAgent: null, tenantAgent: null, privateAccessConnector: null },
}

function answer(state, route) {
  const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
  const body = path.includes('dashboard') ? summary : ANSWERS[path] ?? respond(state, route.request())
  return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) })
}

/** Long names are the ones that push things out of place. */
function useLongNames(state) {
  Object.assign(state.forwardings[0], { hostName: LONG, description: 'Banco de dados de produção do sistema financeiro' })
  state.catalog[0].link.label = 'Painel de monitoramento da infraestrutura de produção'
  state.hostLinks[0].hostName = LONG
  state.snippets[0].name = 'Reiniciar o serviço de fila e conferir o consumo de memória'
  state.snippets[0].command = `journalctl --unit ${LONG} --since today --no-pager | tail -n 200`
  state.agents[0].name = 'Notebook corporativo da Ana Carolina de Albuquerque Souza'
  state.files['/'][1].name = `${LONG}-relatorio-consolidado.tar.gz`
}

// `standard`: already on the visual standard, so the title must be in the same place on all of them.
const SCREENS = [
  { path: '/dashboard', standard: true }, { path: '/links', standard: true }, { path: '/forwardings', standard: true },
  { path: '/snippets', standard: true }, { path: '/agents', standard: true }, { path: '/files/1' },
  { path: '/admin/groups', standard: true }, { path: '/admin/bastions', standard: true }, { path: '/admin/users', standard: true },
  { path: '/admin/session-audit', standard: true }, { path: '/hosts?view=all', ready: '[data-host-id="24"]' },
]

// Not on the visual standard yet: nothing may be cut, covered or push the page sideways.
// Out of this list: platform screens (another profile) and the administrative dashboard (needs its own data).
const OTHER_WIDTHS = [390, 1024, 1366]
const OTHER_SCREENS = [
  '/secrets', '/vault', '/profile', '/security', '/feedback', '/pem-keys', '/admin/settings', '/admin/integrations', '/admin/acl', '/admin/logs', '/admin/reports',
  '/admin/webhooks', '/admin/mcp-tokens', '/admin/reports/sessions', '/admin/reports/devices', '/admin/sftp-audit',
  '/admin/session-command-policies',
].map((path) => ({ path }))

/** A phone width collapses the side menu and it stays collapsed: a computer is measured with the menu open, as it starts. */
async function openSidebar(page, width) {
  if (width <= 768) return
  const collapsed = page.locator('.sidebar-logo.is-collapsed')
  if (await collapsed.count()) await collapsed.click()
}

/** Two equal readings in a row: transitions and late data are over. No fixed delay. */
async function settledLayout(page) {
  let previous = ''
  for (let attempt = 0; attempt < 40; attempt++) {
    const view = await page.evaluate(inspectLayout)
    const current = JSON.stringify(view)
    if (current === previous) return view
    previous = current
    await page.waitForTimeout(80)
  }
  throw new Error('A tela não parou de se mover')
}

/** One load, then the application's own router, as a person does: a full reload per screen costs seconds and proves nothing here. */
async function goTo(page, path) {
  if (!page.url().startsWith(FRONTEND)) return page.goto(`${FRONTEND}${path}`, { waitUntil: 'domcontentloaded' })
  const previous = await page.locator('h1').first().elementHandle()
  await page.evaluate((target) => {
    history.pushState({}, '', target)
    dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  }, path)
  return previous.waitForElementState('hidden')
}

async function measure(session, screen, widths) {
  const started = Date.now()
  await session.page.setViewportSize({ width: 1366, height: 860 })
  const firstLoad = !session.page.url().startsWith(FRONTEND)
  await goTo(session.page, screen.path)
  await session.page.locator(screen.ready ?? 'h1').first().waitFor({ timeout: firstLoad ? 45_000 : 15_000 })
  await session.page.waitForLoadState('networkidle')
  assert.equal(new URL(session.page.url()).pathname, screen.path.split('?')[0], 'A tela medida deve ser a pedida')
  const loaded = Date.now()
  for (const width of widths) {
    await session.page.setViewportSize({ width, height: 860 })
    await openSidebar(session.page, width)
    const view = await settledLayout(session.page)
    const where = `${screen.path} em ${width}px (${session.label})`
    if (view.problems.length || process.env.LAYOUT_SHOTS) await session.page.screenshot({ path: artifactPath(`layout${screen.path.replace(/\W+/g, '-')}-${session.label}-${width}.png`) })
    found.problems.push(...view.problems.map((problem) => `${where}: ${problem}`))
    if (screen.standard) found.places.push({ where, width, label: session.label, ...view.place, frame: view.frame })
  }
  if (process.env.LAYOUT_TIMING) console.log(`${screen.path} ${session.label}: abrir ${loaded - started} ms, medir ${Date.now() - loaded} ms`)
}

/** The title does not jump when the person changes screen, and the side margins are the same. */
function comparePlaces(places) {
  const problems = []
  for (const width of WIDTHS) {
    const [reference, ...others] = places.filter((item) => item.width === width)
    if (!reference) continue
    for (const item of others) {
      if (Math.abs(item.left - reference.left) > 1 || Math.abs(item.top - reference.top) > 1) problems.push(`${item.where}: título em ${item.left},${item.top}; em ${reference.where} fica em ${reference.left},${reference.top}`)
    }
    if (width <= 1366 && Math.abs(reference.frame.left - reference.frame.right) > 1) problems.push(`${reference.where}: margens diferentes, ${reference.frame.left}px e ${reference.frame.right}px`)
    for (const item of others) {
      if (item.frame && Math.abs(item.frame.right - reference.frame.right) > 1) problems.push(`${item.where}: margem direita de ${item.frame.right}px; em ${reference.where} é de ${reference.frame.right}px`)
    }
  }
  return problems
}

/** A check that never fails proves nothing: a page with known defects must be refused. */
async function checkDetector(page) {
  await page.setContent(`<body style="margin:0"><h1>Teste</h1><div style="width:${WIDTHS[0] * 9}px;height:4px"></div>
    <button style="position:absolute;left:20px;top:80px;width:90px">Um</button><button style="position:absolute;left:60px;top:80px;width:90px">Dois</button></body>`)
  const { problems } = await page.evaluate(inspectLayout)
  assert.ok(problems.some((problem) => problem.startsWith('rolagem lateral')), 'O detector deve apontar rolagem lateral')
  assert.ok(problems.some((problem) => problem.startsWith('sobrepostos')), 'O detector deve apontar sobreposição')
  await page.setContent(`<body style="margin:0"><h1>Teste</h1><div style="width:120px;overflow:hidden"><button style="width:200px">Salvar</button></div><button style="width:30px;overflow:hidden;white-space:nowrap" class="n-button"><span class="n-button__content">Texto comprido</span></button></body>`)
  const cut = (await page.evaluate(inspectLayout)).problems
  assert.ok(cut.some((problem) => problem.startsWith('cortado')), 'O detector deve apontar botão cortado')
  assert.ok(cut.some((problem) => problem.startsWith('texto cortado')), 'O detector deve apontar texto cortado')
  // Scrolled out of its own panel is normal, not a defect.
  await page.setContent(`<body style="margin:0"><h1>Teste</h1><div style="height:40px;overflow:auto"><div style="height:60px"></div><button style="height:40px">Pasta</button></div><button style="height:40px">Ajuda</button></body>`)
  assert.deepEqual((await page.evaluate(inspectLayout)).problems, [], 'O detector não deve reclamar de item rolado para fora')
}

const found = { problems: [], places: [] }
const review = (theme, locale, screens, widths) => async (browser) => {
  const session = await startSession(browser, { theme, width: 1366, locale, answer })
  session.label = `${theme}-${locale}`
  session.page.setDefaultTimeout(15_000)
  useLongNames(session.state)
  for (const screen of screens) await measure(session, screen, widths)
  await session.page.context().close()
}

async function reviewDetector(browser) {
  const page = await browser.newPage({ viewport: { width: WIDTHS[0], height: 860 } })
  await checkDetector(page)
  await page.close()
}

/** English has the longer words: the narrow and the usual widths are enough to see them. */
const ENGLISH_WIDTHS = [360, 768, 1024, 1366]
const inGroups = (screens) => [0, 1, 2].map((part) => screens.filter((_, index) => index % 3 === part))

const SETS = {
  standard: [
    ...inGroups(SCREENS).map((screens) => review('dark', 'pt-BR', screens, WIDTHS)),
    ...inGroups(SCREENS).map((screens) => review('light', 'en', screens, ENGLISH_WIDTHS)),
  ],
  other: [...inGroups(OTHER_SCREENS).map((screens) => review('dark', 'pt-BR', screens, OTHER_WIDTHS)), reviewDetector],
}

/** Two sets, two processes: they run side by side and each one stays inside the time limit of the coverage run. */
async function main(set) {
  await runAll(SETS[set], 'Medição concluída')
  const problems = [...found.problems, ...['dark-pt-BR', 'light-en'].flatMap((label) => comparePlaces(found.places.filter((item) => item.label === label)))]
  if (problems.length) throw new Error(`${problems.length} problemas de posição\n${problems.join('\n')}`)
  console.log(set === 'standard' ? `Largura e posição: ${SCREENS.length} telas do padrão em ${WIDTHS.length} larguras aprovadas` : `Largura e posição: outras ${OTHER_SCREENS.length} telas em ${OTHER_WIDTHS.length} larguras aprovadas`)
}

function runLayoutReview(set) {
  main(set).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
module.exports = { runLayoutReview }

if (process.argv[1] && resolve(process.argv[1]) === __filename) runLayoutReview('standard')
