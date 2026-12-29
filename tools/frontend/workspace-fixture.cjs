// NA-0234: synthetic API and the way a person uses the five workspace screens, shared by the visual and the instability reviews.
const assert = require('node:assert/strict')
const { artifactPath } = require('../shared/private-artifacts.cjs')
const { attachBrowserCoverage } = require('../coverage/playwright-coverage.cjs')

const FRONTEND = process.env.FRONTEND_BASE || 'http://127.0.0.1:5173'
const now = new Date().toISOString()
const later = new Date(Date.now() + 3_600_000).toISOString()
const ana = { id: 1, name: 'Ana Souza', email: 'ana@example.test' }
const NO_LABEL_ROLES = new Set(['button', 'link', 'textbox', 'switch', 'combobox', 'menuitem'])

function token() {
  const issued = Math.floor(Date.now() / 1000)
  const payload = { sub: '1', userId: 1, tenantId: 7, name: ana.name, role: 'admin', email: ana.email, stage: 'authenticated', iat: issued, exp: issued + 3600 }
  return `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.harness`
}

const forwarding = (id, hostId, hostName, description, port, extra = {}) => ({ id, hostId, hostName, hostIp: `${hostName}.example.test`, description, localPort: port, remoteHost: '192.0.2.20', remotePort: port, bindAddress: '127.0.0.1', autoStart: false, webEnabled: false, webProtocol: 'http', hostConnectionMode: 'AUTO', createdAt: now, updatedAt: now, ...extra })
const link = (id, label, urlTemplate, extra = {}) => ({ id, label, urlTemplate, openMode: 'new_tab', sourceType: 'manual', sourceStatus: 'manual', ...extra })
const linkHost = { id: 1, name: 'web-prod-01', ip: 'web.example.test', port: 22, sshUser: 'ops' }
const snippet = (id, name, command, extra = {}) => ({ id, name, command, description: null, scope: 'PERSONAL', groupId: null, group: null, createdBy: ana, createdAt: now, updatedAt: now, ...extra })
const agent = (id, name, extra = {}) => ({ id, name, active: true, isDefault: false, siteName: null, environment: null, privateAccess: null, revokedAt: null, lastSeenAt: now, createdAt: now, hostname: 'edge', platform: 'linux', arch: 'x64', online: true, agentType: 'PROXY_AGENT', agentMode: 'USER_BOUND', version: '1.6.0', versionStatus: 'current', tlsMode: 'verified', heartbeatAgeMs: 200, owner: ana, ...extra })
const file = (name, type = 'file', parent = '/') => ({ name, path: parent + name, type, size: 2048, permissions: 'rw-r--r--', owner: 1000, group: 1000, modifiedAt: now })

function createServer(theme) {
  const operation = { id: 10, name: 'Operação', description: null, scope: 'TEAM', createdById: 1, createdAt: now, updatedAt: now }
  return {
    calls: [], connectSftp: true,
    preferences: {
      ui: { themeMode: theme, autoCollapseSidebarOnTerminal: false, terminalDisplayMode: 'workspace' },
      terminal: { preset: 'auto', fontSize: 14, fontFamily: 'monospace', theme: 'one-dark', rightClickMode: 'paste', multilinePasteMode: 'always', middleClickPasteEnabled: true, autoFullscreenOnConnect: false },
      hosts: { displayMode: 'cards', favoriteHostIds: [], recentHostIds: [], quickAccessCollapsed: true, productivityCollapsed: false, foldersPanelExpanded: false, groupsPanelExpanded: false, tagsPanelExpanded: false },
      snippets: { pickerView: 'flat', pageView: 'flat' },
    },
    forwardings: [forwarding(1, 1, 'web-prod-01', 'Banco de produção', 5432), forwarding(2, 2, 'db-principal', 'Painel interno', 8080, { bindAddress: '0.0.0.0' })],
    tunnels: [],
    catalog: [{ host: linkHost, link: link(1, 'Grafana', 'https://grafana.example.test/?host={{HOST.NAME}}') }, { host: linkHost, link: link(2, 'Console', 'https://{{HOST.IP}}/', { sourceType: 'integration', sourceProvider: 'onepassword', sourceStatus: 'stale' }) }],
    hostLinks: [{ id: 12, type: 'public_once', hostId: 1, hostName: 'web-prod-01', hostIp: 'web.example.test', createdBy: ana, createdAt: now, expiresAt: later, status: 'active', activeSessions: 1, pinRequired: true, pin: '4821', url: 'https://na.example.test/j/abc' }],
    groups: [operation],
    snippets: [snippet(1, 'Status do nginx', 'systemctl status nginx', { scope: 'TEAM', groupId: 10, group: { id: 10, name: 'Operação', scope: 'TEAM' } }), snippet(2, 'Uso de disco', 'df -h')],
    agents: [agent(1, 'Notebook da Ana'), agent(2, 'Gateway SP', { agentMode: 'SERVICE_BOUND', tlsMode: 'insecure' }), agent(3, 'Agente antigo', { online: false, active: false, revokedAt: now })],
    files: { '/': [file('backup', 'directory'), file('notas.txt'), file('fotos.zip')], '/backup': [] },
  }
}

const removeById = (list, id) => list.splice(list.findIndex((item) => item.id === id), 1)

function respondTunnels(state, method, path, body) {
  if (path === '/forwardings') return state.forwardings
  if (path === '/tunnels' && method === 'GET') return state.tunnels
  if (path === '/tunnels') {
    const tunnel = { id: 't1', hostId: body.hostId, hostName: 'web-prod-01', localPort: body.localPort, requestedLocalPort: body.localPort, assignedLocalPort: body.localPort, bindAddress: '127.0.0.1', usedPortFallback: false, remoteHost: body.remoteHost, remotePort: body.remotePort, connectionMethod: 'direct', createdAt: now }
    state.tunnels = [tunnel]
    return tunnel
  }
  if (path.startsWith('/tunnels/')) { state.tunnels = []; return null }
  const saved = state.forwardings.find((item) => path === `/forwardings/${item.hostId}/${item.id}`)
  if (saved && method === 'PATCH') return Object.assign(saved, body)
  if (saved && method === 'DELETE') removeById(state.forwardings, saved.id)
  return null
}

function respondLibrary(state, method, path, body) {
  const id = Number(path.split('/')[2])
  if (path === '/snippet-groups' && method === 'POST') { const group = { ...state.groups[0], id: 11, ...body }; state.groups.push(group); return group }
  if (path === '/snippet-groups') return state.groups
  if (path === '/snippets' && method === 'GET') return state.snippets
  if (path.startsWith('/snippet-groups/') && method === 'DELETE') return removeById(state.groups, id)
  if (method === 'DELETE') return removeById(state.snippets, id)
  return null
}

function respondAgents(state, method, path) {
  const [, , id, action] = path.split('/')
  if (path === '/agents') return state.agents
  if (path === '/agents/downloads') return [{ platform: 'linux', fileName: 'nodeaccess-agent-linux', available: true, downloadUrl: '/x' }]
  const current = state.agents.find((item) => item.id === Number(id))
  if (action === 'impact') return { hostCount: 2, activeSessionCount: 1, online: true, safeToRevoke: false }
  if (action === 'default') return Object.assign(current, { isDefault: true })
  if (action === 'reactivate') return Object.assign(current, { revokedAt: null, active: true })
  if (action === 'permanent') return removeById(state.agents, Number(id))
  if (method === 'DELETE') return Object.assign(current, { revokedAt: now, active: false, online: false })
  return null
}

function respondFiles(state, path, query, body) {
  const [, , , action] = path.split('/')
  const target = query.get('path') ?? body?.path ?? '/'
  const parent = target.slice(0, target.lastIndexOf('/')) || '/'
  if (action === 'ping') return state.connectSftp ? { ok: true, home: '/' } : undefined
  if (action === 'list') return { path: target, entries: state.files[target] ?? [] }
  if (action === 'mkdir') { state.files['/'].push(file(target.split('/').pop(), 'directory')); return { ok: true } }
  if (action === 'rename') { state.files['/'].find((item) => item.path === body.oldPath).name = body.newPath.split('/').pop(); return { ok: true } }
  if (action === 'file') { state.files[parent] = state.files[parent].filter((item) => item.path !== target); return { ok: true } }
  return null
}

const FIXED = {
  '/hosts': { data: [{ id: 1, name: 'web-prod-01', ip: 'web.example.test', port: 22, accessProtocol: 'ssh' }], total: 1, page: 1, limit: 40, totalPages: 1 },
  '/hosts/by-ids': [{ id: 1, name: 'web-prod-01', ip: 'web.example.test' }],
  '/settings/manual': { enabled: false },
  '/features': { agentsLicensed: true, secretsLicensed: true, snippetsLicensed: true, portForwardingLicensed: true },
  '/settings': { tenant: { id: 7, name: 'Acme', slug: 'acme' }, license: { maxUsers: 10, maxHosts: 50, activeUsers: 1, registeredHosts: 1, hasKey: true, featureEntitlements: {}, integrationEntitlements: {} } },
}

function respond(state, request) {
  const url = new URL(request.url())
  const path = url.pathname.replace('/api/v1', '')
  const method = request.method()
  const body = method === 'GET' ? null : request.postDataJSON()
  if (method !== 'GET') state.calls.push(`${method} ${path}`)
  if (path === '/auth/refresh') return { accessToken: token() }
  if (path.endsWith('/preferences')) return method === 'PATCH' ? Object.assign(state.preferences, body) : state.preferences
  if (FIXED[path]) return FIXED[path]
  if (path === '/hosts/associated-links/catalog' || path.includes('associated-links')) return state.catalog
  if (path.startsWith('/tunnels') || path.startsWith('/forwardings')) return respondTunnels(state, method, path, body)
  if (path.startsWith('/snippet')) return respondLibrary(state, method, path, body)
  if (path.startsWith('/agents')) return respondAgents(state, method, path)
  if (path.startsWith('/sftp/')) return respondFiles(state, path, url.searchParams, body)
  if (path === '/host-links') return state.hostLinks
  if (path.startsWith('/host-links/')) { state.hostLinks[0].status = 'revoked'; state.hostLinks[0].activeSessions = 0; return null }
  if (path.includes('device')) return { alerts: [], devices: [] }
  if (path.startsWith('/logs')) return { data: [], total: 0 }
  return []
}

/** What the browser itself reports, not only what the page shows. */
async function watch(page) {
  const cdp = await page.context().newCDPSession(page)
  const problems = []
  await Promise.all(['Runtime.enable', 'Log.enable', 'Network.enable', 'Accessibility.enable'].map((command) => cdp.send(command)))
  cdp.on('Runtime.exceptionThrown', ({ exceptionDetails }) => problems.push(`exceção: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`))
  cdp.on('Runtime.consoleAPICalled', ({ type, args }) => {
    if (type === 'error' || type === 'warning') problems.push(`${type}: ${args.map((arg) => arg.value ?? arg.description).join(' ').slice(0, 300)}`)
  })
  cdp.on('Log.entryAdded', ({ entry }) => { if (entry.level === 'error') problems.push(`navegador: ${entry.text} ${entry.url ?? ''}`) })
  cdp.on('Network.loadingFailed', ({ errorText, canceled }) => { if (!canceled && errorText !== 'net::ERR_ABORTED') problems.push(`rede: ${errorText}`) })
  return { cdp, problems }
}

async function checkAccessibleNames(cdp, screen) {
  const { nodes } = await cdp.send('Accessibility.getFullAXTree')
  const nameless = nodes.filter((node) => !node.ignored && NO_LABEL_ROLES.has(node.role?.value) && !node.name?.value?.trim())
  const found = await Promise.all(nameless.map(({ backendDOMNodeId }) => cdp.send('DOM.getOuterHTML', { backendNodeId: backendDOMNodeId }).then(({ outerHTML }) => outerHTML.slice(0, 200), () => 'elemento removido')))
  assert.deepEqual(found, [], `${screen}: controles sem nome para leitor de tela`)
}

async function checkLayout(session, screen) {
  const overflow = await session.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(overflow <= 0, `${screen}: a página não pode rolar para o lado`)
  await checkAccessibleNames(session.cdp, screen)
  await session.page.screenshot({ path: artifactPath(`workspace-${screen}-${session.label}.png`) })
}

async function open(session, path, title) {
  await session.page.goto(`${FRONTEND}${path}`, { waitUntil: 'domcontentloaded' })
  await session.page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor()
}

/** The "?" opens by keyboard and gives the focus back when closed. */
async function checkHelp(page, expected) {
  const help = page.locator('[data-screen-help]').first()
  await help.focus()
  await page.keyboard.press('Enter')
  await page.locator('.n-drawer').getByText(expected).first().waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.n-drawer').waitFor({ state: 'detached' })
  assert.equal(await help.evaluate((element) => element === document.activeElement), true, 'O foco volta para o botão de ajuda')
}

async function choose(page, trigger, option) {
  await trigger.click()
  await page.locator('.n-dropdown-option').filter({ hasText: new RegExp(`^\\s*${option}\\s*$`) }).last().click()
}
const rowMenu = (page, name, option) => choose(page, page.getByRole('button', { name: `Ações de ${name}`, exact: true }), option)

async function confirmDialog(page, action) {
  const dialog = page.locator('.n-dialog')
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).waitFor()
  await dialog.getByRole('button', { name: action, exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
}

/** Signed-in browser whose API answers through `answer(state, route)`. */
async function startSession(browser, { theme, width, locale = 'pt-BR', answer }) {
  const state = createServer(theme)
  const context = await browser.newContext({ viewport: { width, height: 860 }, locale, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] })
  await context.addInitScript(([access, mode, language]) => {
    if (location.protocol === 'chrome-error:') return
    localStorage.setItem('na_access_token', access)
    localStorage.setItem('na_refresh_token', 'workspace-screens-harness')
    localStorage.setItem('nodeaccess_locale', language)
    localStorage.setItem('na_ui_theme_mode', mode)
  }, [token(), theme, locale])
  await context.route('**/api/v1/**', (route) => answer(state, route))
  const page = await context.newPage()
  page.setDefaultTimeout(30_000)
  await attachBrowserCoverage(page, browser)
  return { page, state, label: `${theme}-${width}`, ...await watch(page) }
}

async function runReviews(session, reviews) {
  for (const review of reviews) {
    try { await review(session) } catch (error) {
      await session.page.screenshot({ path: artifactPath(`workspace-failure-${session.label}.png`) })
      throw new Error(`${review.name} (${session.label}): ${error.message}\n${session.problems.join('\n')}`, { cause: error })
    }
  }
  await session.page.context().close()
}

/** Runs three variations at a time, to not compete for a small machine, and reports all the failures, not only the first. */
async function runAll(variations, success) {
  const { chromium } = require('playwright')
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/chromium-browser' })
  try {
    const waiting = [...variations]
    const failures = []
    const worker = async () => {
      while (waiting.length) await waiting.shift()(browser).catch((error) => failures.push(error.message))
    }
    await Promise.all([worker(), worker(), worker()])
    if (failures.length) throw new Error(failures.join('\n\n'))
    console.log(success)
  } finally { await browser.close() }
}

module.exports = { FRONTEND, checkAccessibleNames, checkHelp, checkLayout, choose, confirmDialog, open, respond, rowMenu, runAll, runReviews, startSession }
