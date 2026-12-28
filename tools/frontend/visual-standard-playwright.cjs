// NA-0234: one visual standard. Real application in Chromium, synthetic API only.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { artifactPath } = require('../shared/private-artifacts.cjs')
const { attachBrowserCoverage } = require('../coverage/playwright-coverage.cjs')

const FRONTEND = process.env.FRONTEND_BASE || 'http://127.0.0.1:5173'
const now = new Date().toISOString()
const BACKGROUND = { dark: 'rgb(15, 17, 24)', light: 'rgb(245, 247, 253)' }
const BLUE = 'rgb(47, 92, 245)'

function token() {
  const issued = Math.floor(Date.now() / 1000)
  const payload = { sub: '1', userId: 1, tenantId: 7, name: 'Ana', role: 'admin', email: 'ana@example.test', stage: 'authenticated', iat: issued, exp: issued + 3600 }
  return `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.harness`
}

const group = { id: 3, tenantId: 7, name: 'NOC', description: 'Plantão', createdAt: now }
const bastion = { id: 5, name: 'ponte', ip: 'ponte.example.test', port: 22, sshUser: 'ops', authType: 'pem', pemKeySource: 'registered', sourceType: 'host', sourceHostId: 9, usage: { directHostCount: 1, inheritedHostCount: 0, groupCount: 2 } }
const users = [{ id: 1, tenantId: 7, name: 'Ana Souza', email: 'ana@example.test', role: 'admin', active: true, canManageHosts: true, groupIds: [3] }]
const summary = { activeSessions: 0, totalSessionsLast30Days: 0, uniqueHostsLast30Days: 0, totalSnippetExecutionsLast30Days: 0, totalSshTunnelsLast30Days: 0, sharedSessionsOwnedLast30Days: 0, sharedSessionsParticipatedLast30Days: 0, topHostsLast30Days: [], topSnippetsLast30Days: [], topSshTunnelsLast30Days: [], weeklyActivityLast4Weeks: [] }

function createAccount(theme) {
  return {
    ui: { themeMode: theme, autoCollapseSidebarOnTerminal: false, terminalDisplayMode: 'workspace' },
    terminal: { preset: 'auto', fontSize: 14, fontFamily: 'monospace', theme: 'one-dark', rightClickMode: 'paste', multilinePasteMode: 'always', middleClickPasteEnabled: true, autoFullscreenOnConnect: false, graphicalOpenMode: 'dedicated', snippetShortcutMode: 'default', hostSwitcherShortcutMode: 'default', showTerminalToolbar: true, sidebarRailPosition: 'right', autocompleteEnabled: true, aiAssistantEnabled: true },
    hosts: { displayMode: 'cards', favoriteHostIds: [], recentHostIds: [], quickAccessCollapsed: true, productivityCollapsed: false, foldersPanelExpanded: false, groupsPanelExpanded: false, tagsPanelExpanded: false, hostsDefaultView: 'home', homeMaxFavorites: 6, homeMaxRecents: 6, sidebarWidth: 224 },
    snippets: { pickerView: 'flat', pageView: 'flat' },
  }
}

function respond(request, account) {
  const path = new URL(request.url()).pathname.replace('/api/v1', '')
  if (path.endsWith('/preferences')) {
    if (request.method() === 'PATCH') Object.assign(account, request.postDataJSON())
    return account
  }
  if (path === '/groups/paginated') return { data: [group], total: 1, page: 1, limit: 20, totalPages: 1 }
  if (path === '/groups') return [group]
  if (path === '/bastions') return [bastion]
  if (path === '/users') return { data: users, total: 1, page: 1, limit: 20, totalPages: 1 }
  if (path === '/hosts') return { data: [], total: 0, page: 1, limit: 40, totalPages: 1 }
  if (path === '/hosts/sidebar-bootstrap') return { summary: { all: 0, global: 0, unfiled: 0, maxHosts: 50, folders: {}, groups: {}, tags: {} }, folders: [], groups: [], tags: [] }
  if (path.includes('dashboard')) return summary
  if (path.includes('device')) return { alerts: [], devices: [] }
  if (path === '/settings/manual') return { enabled: false }
  if (path === '/features') return { agentsLicensed: true, secretsLicensed: true, sessionAuditLicensed: true }
  if (path === '/settings') return { tenant: { id: 7, name: 'Acme', slug: 'acme' }, license: { maxUsers: 10, maxHosts: 50, activeUsers: 1, registeredHosts: 0, hasKey: true, featureEntitlements: {}, integrationEntitlements: {} } }
  if (path.startsWith('/session-audit')) return { data: [], total: 0, page: 1, limit: 20 }
  return []
}

/** Every screen: standard background, 20 px title, at most one filled blue button in the header, no sideways scroll. */
async function checkScreen(page, path, title, theme) {
  await page.goto(`${FRONTEND}${path}`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor()
  const view = await page.evaluate((blue) => ({
    background: getComputedStyle(document.body).backgroundColor,
    title: getComputedStyle(document.querySelector('h1')).fontSize,
    primary: [...document.querySelectorAll('.na-page-header button')].filter((button) => getComputedStyle(button).backgroundColor === blue).length,
    overflow: document.documentElement.scrollWidth - innerWidth,
  }), BLUE)
  assert.equal(view.background, BACKGROUND[theme], `${path}: fundo do padrão`)
  assert.equal(view.title, '20px', `${path}: tamanho do título`)
  assert.ok(view.primary <= 1, `${path}: um só botão principal`)
  assert.ok(view.overflow <= 0, `${path}: a página não pode rolar para o lado`)
}

async function checkRowMenu(page, name, first) {
  await page.getByRole('button', { name: `Ações de ${name}` }).click()
  const options = page.locator('.n-dropdown-option')
  await options.first().waitFor()
  assert.equal((await options.first().innerText()).trim(), first)
  assert.match((await options.last().innerText()).trim(), /^Excluir/, 'Excluir é a última ação')
  await page.keyboard.press('Escape')
  await options.first().waitFor({ state: 'detached' })
}

async function checkNotice(page, account) {
  const notice = page.locator('[data-context-notice="audit"]')
  await checkScreen(page, '/admin/session-audit', 'Auditoria de Sessão SSH', account.ui.themeMode)
  await notice.waitFor()
  assert.equal(await notice.getByRole('link').getAttribute('href'), '/security#security-audit')
  const saved = page.waitForResponse((response) => response.url().endsWith('/preferences') && response.request().method() === 'PATCH')
  await notice.getByRole('button', { name: 'Entendi' }).click()
  await notice.waitFor({ state: 'detached' })
  await saved
  assert.deepEqual(account.ui.seenNotices, ['audit'], '"Entendi" fica salvo na conta')
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await notice.count(), 0, 'O aviso não volta')
  await page.locator('[data-security-topic="audit"]').waitFor()
}

async function run(browser, theme, width) {
  const account = createAccount(theme)
  const context = await browser.newContext({ viewport: { width, height: 860 }, serviceWorkers: 'block' })
  await context.addInitScript(([access, mode]) => {
    localStorage.setItem('na_access_token', access)
    localStorage.setItem('na_refresh_token', 'visual-standard-harness')
    localStorage.setItem('nodeaccess_locale', 'pt-BR')
    localStorage.setItem('na_ui_theme_mode', mode)
  }, [token(), theme])
  await context.route('**/api/v1/**', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(respond(route.request(), account)) }))
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  await attachBrowserCoverage(page, browser)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))

  await checkScreen(page, '/dashboard', 'Início', theme)
  await page.locator('[data-step="host"][aria-current="step"]').getByRole('button').waitFor()
  assert.equal(await page.locator('[data-home-steps] button').count(), 1, 'Só o próximo passo tem botão')
  await page.screenshot({ path: artifactPath(`visual-home-${theme}-${width}.png`) })

  await checkScreen(page, '/admin/groups', 'Grupos de usuários', theme)
  await page.locator('[data-screen-help]').click()
  await page.locator('.n-drawer').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.n-drawer').waitFor({ state: 'detached' })
  if (width > 900) await checkRowMenu(page, 'NOC', 'Acessos')
  await page.screenshot({ path: artifactPath(`visual-groups-${theme}-${width}.png`) })

  await checkScreen(page, '/admin/bastions', 'Bastion Hosts', theme)
  await page.getByText('1 host direto · 2 grupos').waitFor()
  await checkScreen(page, '/admin/users', 'Usuários', theme)
  await page.locator('[data-tone="success"]').first().waitFor()
  await checkScreen(page, '/links', 'Links', theme)
  await checkNotice(page, account)
  assert.deepEqual(errors, [])
  await context.close()
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/chromium-browser' })
  try {
    await Promise.all([run(browser, 'dark', 1366), run(browser, 'light', 1366), run(browser, 'light', 390)])
    console.log('Padrão visual: escuro, claro e celular aprovados')
  } finally { await browser.close() }
}

main().catch((error) => { console.error(error); process.exit(1) })
