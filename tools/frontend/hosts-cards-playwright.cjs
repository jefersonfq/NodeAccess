#!/usr/bin/env node
/* Host cards: quiet actions, copyable address, optional details and the permanent offline agent warning. */
const { artifactPath } = require('../shared/private-artifacts.cjs')
const { attachBrowserCoverage } = require('../coverage/playwright-coverage.cjs')
const { chromium } = require('playwright')
const assert = require('node:assert/strict')

const FRONTEND = (process.env.FRONTEND_BASE || 'http://127.0.0.1:5173').replace(/\/$/, '')
const THEME = process.env.UI_THEME === 'light' ? 'light' : 'dark'
const LONG_NAME = 'db-principal-mysql-cluster-sao-paulo-replica-02'
const BLUE = 'rgb(47, 92, 245)'
const now = new Date().toISOString()

function token() {
  const issued = Math.floor(Date.now() / 1000)
  const payload = { sub: '1', userId: 1, tenantId: 7, name: 'Admin', role: 'admin', email: 'admin@example.test', stage: 'authenticated', iat: issued, exp: issued + 3600 }
  return `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.harness`
}

const tag = (id, name, color) => ({ id, tenantId: 7, name, color })
const baseHost = {
  tenantId: 7, description: null, port: 22, accessProtocol: 'ssh', operatingSystem: 'ubuntu', sshUser: 'ops', authType: 'password',
  connectionMode: 'direct', scope: 'global', ownerId: null, groupId: null, folderId: null, bastionId: null, pemKeyId: null,
  effectiveBastionId: null, effectiveBastionName: null, effectiveBastionSource: 'none', inventoryParentId: null, inventoryParentName: null,
  tags: [], associatedLinks: [], accessPermissions: { view: true, connect: true, edit: true, admin: true }, createdAt: now, updatedAt: now,
}
const hosts = [
  { ...baseHost, id: 21, name: 'web-prod-01', ip: 'web-01.example.test', tags: [tag(1, 'Produção', '#ef4444'), tag(2, 'Backup', '#22c55e')] },
  { ...baseHost, id: 22, name: LONG_NAME, ip: 'db-02.example.test', authType: 'pem_password', operatingSystem: 'debian' },
  { ...baseHost, id: 23, name: 'win-financeiro', ip: 'win-03.example.test', port: 3389, accessProtocol: 'rdp', operatingSystem: 'windows_server', authType: 'pem' },
  { ...baseHost, id: 24, name: 'filial-sul', ip: 'sul-04.example.test', connectionMode: 'agent_tenant' },
]
const person = (id, userId, name) => ({
  id, user: { id: userId, name, email: `${name.toLowerCase()}@example.test`, avatarUrl: null, avatarVersion: null }, startedAt: now, lastSeenAt: now,
  durationSeconds: 10, connectionMethod: 'direct', accessType: 'authenticated', clientIp: null, agentRemoteIp: null, agentNameSnapshot: null,
})
const presence = {
  generatedAt: now, refreshAfterSeconds: 30, totals: { activeSessions: 2, activeHosts: 1, uniqueUsers: 2, concurrentHosts: 1 },
  hosts: [{ host: { ...hosts[0], scope: 'GLOBAL', accessProtocol: 'SSH', groupName: null }, activeSessions: 2, uniqueUsers: 2, oldestStartedAt: now, lastStartedAt: now, lastSeenAt: now, sessions: [person(1, 1, 'Alice'), person(2, 2, 'Bob')] }],
}
const hostQueries = []

function respond(url) {
  const path = url.pathname.replace('/api/v1', '')
  if (path === '/hosts/sidebar-bootstrap') return { summary: { all: 4, global: 4, unfiled: 4, maxHosts: 50, folders: {}, groups: {}, tags: {} }, folders: [], groups: [], tags: [] }
  if (path === '/hosts') {
    const term = url.searchParams.get('search') || ''
    hostQueries.push(term)
    const data = hosts.filter((host) => host.name.includes(term))
    return { data, total: data.length, page: 1, limit: 40, totalPages: 1 }
  }
  if (path === '/sessions/access-map') return presence
  if (path === '/agents/status') return { online: false, userAgent: null, tenantAgent: null, privateAccessConnector: null }
  if (path === '/features') return { multiConnect: true, agentsLicensed: true }
  if (path === '/settings') return { tenant: { id: 7, name: 'Acme', slug: 'acme' }, license: { maxUsers: 10, maxHosts: 50, activeUsers: 1, registeredHosts: 4, hasKey: true, featureEntitlements: {}, integrationEntitlements: {} } }
  return []
}

async function checkCard(page, card) {
  const connect = card.locator('[data-host-connect-button]')
  const background = () => connect.evaluate((element) => getComputedStyle(element).backgroundColor)
  await page.mouse.move(0, 0)
  await page.waitForTimeout(400)
  assert.notEqual(await background(), BLUE, 'Conectar deve ficar discreto fora do cartão em uso')
  const shadowBefore = await card.evaluate((element) => getComputedStyle(element).boxShadow)
  await card.hover({ position: { x: 8, y: 8 } })
  await page.waitForTimeout(400)
  assert.equal(await background(), BLUE, 'Conectar deve ficar azul no cartão em uso')
  assert.equal(await card.evaluate((element) => getComputedStyle(element).boxShadow), shadowBefore, 'O cartão não deve parecer clicável')
  assert.equal(await card.getByRole('button', { name: /Excluir/ }).count(), 0, 'Excluir fica só no menu')
}

async function checkFields(page, card, offline) {
  const field = (name) => page.locator(`[data-card-field="${name}"]`)
  await page.getByTestId('hosts-view-options').click()
  await field('tags').waitFor()
  await page.screenshot({ path: artifactPath(`hosts-cards-${THEME}-options.png`) })
  for (const name of ['protocol', 'auth', 'route', 'operatingSystem', 'tags', 'presence']) await field(name).click()
  await card.getByText('Produção').waitFor({ state: 'detached' })
  assert.equal(await card.locator('[data-host-presence-pill], [data-host-card-auth], [data-protocol-icon]').count(), 0, 'Detalhes ocultos continuam no cartão')
  assert.ok(await offline.isVisible(), 'O aviso de agente offline não pode ser ocultado')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await offline.waitFor()
  assert.equal(await card.getByText('Produção').count(), 0, 'A escolha deve ser lembrada')
  await page.getByTestId('hosts-view-options').click()
  for (const name of ['protocol', 'auth', 'route', 'operatingSystem', 'tags', 'presence']) await field(name).click()
  await card.getByText('Produção').waitFor()
  await page.keyboard.press('Escape')
}

async function checkBulkOptions(page) {
  const options = page.getByTestId('hosts-view-options')
  const choose = async (label) => {
    await options.click()
    await page.locator('.n-popover:visible').getByText(label, { exact: true }).click()
    await page.locator('[data-card-field="tags"]').waitFor({ state: 'hidden' })
  }
  await choose('Ações em massa')
  await page.locator('[data-host-id="21"] .n-checkbox').first().waitFor()
  await choose('Sair da seleção')
  await page.locator('[data-host-id="21"] .n-checkbox').first().waitFor({ state: 'detached' })
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/chromium-browser' })
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] })
    await context.addInitScript(({ authToken, theme }) => {
      localStorage.setItem('na_access_token', authToken)
      localStorage.setItem('na_refresh_token', 'hosts-cards-harness')
      localStorage.setItem('nodeaccess_locale', 'pt-BR')
      localStorage.setItem('na_ui_theme_mode', theme)
    }, { authToken: token(), theme: THEME })
    await context.route('**/api/v1/**', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(respond(new URL(route.request().url()))) }))
    const page = await context.newPage()
    // Opt-in (BROWSER_COVERAGE_DIR): the Sonar coverage run collects the Vue code this flow exercises.
    await attachBrowserCoverage(page, browser)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`${FRONTEND}/hosts?view=all`, { waitUntil: 'domcontentloaded' })

    const card = page.locator('[data-host-id="21"]')
    const offline = page.locator('[data-host-id="24"] [data-host-agent-offline]')
    await card.waitFor()
    await offline.waitFor()
    assert.ok(await page.locator('[data-host-id="24"] [data-host-connect-button]').isDisabled())
    await checkCard(page, card)
    await page.screenshot({ path: artifactPath(`hosts-cards-${THEME}.png`) })

    const name = page.locator('[data-host-id="22"] [data-host-card-name]')
    assert.equal((await name.innerText()).trim(), LONG_NAME)
    assert.ok(await name.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), 'O nome completo deve caber no cartão')

    const addressBox = await card.locator('[data-host-copy-address]').boundingBox()
    assert.ok(addressBox.height < 24, 'O endereço deve caber em uma linha')

    // A recarga vem antes: a coleta de cobertura descarta o que rodou na página anterior.
    await checkFields(page, card, offline)

    // Copiar pelo mouse e pelo teclado não pode iniciar uma conexão.
    for (const action of ['click', 'Enter']) {
      await page.evaluate(() => navigator.clipboard.writeText(''))
      const address = card.locator('[data-host-copy-address]')
      if (action === 'click') await address.click()
      else await address.press(action)
      await page.waitForFunction(async () => (await navigator.clipboard.readText()) === 'web-01.example.test')
      assert.equal(new URL(page.url()).pathname, '/hosts', 'Copiar o IP não deve conectar')
    }

    await card.locator('[data-host-presence-pill]').hover()
    await page.getByText('bob@example.test', { exact: false }).waitFor()
    // Levar o mouse até a lista não pode fechá-la: a pessoa pode querer copiar um e-mail.
    await page.getByText('bob@example.test', { exact: false }).hover()
    await page.waitForTimeout(500)
    assert.ok(await page.getByText('bob@example.test', { exact: false }).isVisible(), 'A lista fechou ao receber o mouse')
    await page.mouse.move(0, 0)
    await page.getByText('bob@example.test', { exact: false }).waitFor({ state: 'hidden' })
    // A lista de pessoas também abre pelo teclado.
    await card.locator('[data-host-presence-pill]').press('Enter')
    await page.getByText('bob@example.test', { exact: false }).waitFor()
    await page.keyboard.press('Escape')
    await page.getByText('bob@example.test', { exact: false }).waitFor({ state: 'hidden' })
    await checkBulkOptions(page)

    // A busca responde à digitação, sem botão e sem uma consulta por tecla.
    hostQueries.length = 0
    await page.locator('.hosts-toolbar-search input').pressSequentially('filial', { delay: 30 })
    await card.waitFor({ state: 'detached' })
    assert.ok(await page.locator('[data-host-id="24"]').isVisible())
    assert.ok(hostQueries.filter(Boolean).length <= 2, `Consultas demais ao digitar: ${hostQueries.join(', ')}`)
    await page.locator('.hosts-toolbar-search input').fill('')
    await card.waitFor()

    await page.locator('.hosts-toolbar').getByText('Lista', { exact: true }).click()
    await page.locator('.hosts-grid').waitFor({ state: 'detached' })
    await page.screenshot({ path: artifactPath(`hosts-cards-${THEME}-list.png`) })
    await page.locator('.hosts-toolbar').getByText('Cards', { exact: true }).click()
    await card.waitFor()

    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(400)
    const cut = await page.locator('.hosts-toolbar, .host-card').evaluateAll((items) => items.filter((item) => item.scrollWidth > item.clientWidth + 1).length)
    assert.equal(cut, 0, 'Barra ou cartão cortado no celular')
    await page.screenshot({ path: artifactPath(`hosts-cards-${THEME}-mobile.png`) })
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({ ok: true, theme: THEME, hostQueries }))
  } finally { await browser.close() }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
