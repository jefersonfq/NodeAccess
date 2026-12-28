#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const { chromium } = require('playwright')
const FRONTEND = (process.env.FRONTEND_BASE || 'http://127.0.0.1:5173').replace(/\/$/, '')
const UI_THEME = process.env.UI_THEME === 'light' ? 'light' : 'dark'
const CDP_URL = process.env.CHROMIUM_CDP_URL || ''

function token() {
  const now = Math.floor(Date.now() / 1000)
  const payload = { sub: '9', tenantId: 7, name: 'Admin', role: 'admin', email: 'admin@example.test', stage: 'authenticated', canManageHosts: true, iat: now, exp: now + 3600 }
  return `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.harness`
}

const base = { active: true, isDefault: false, siteName: null, environment: null, privateAccess: null, revokedAt: null, lastSeenAt: new Date().toISOString(), createdAt: new Date().toISOString(), hostname: 'edge-01', platform: 'linux', arch: 'x64', remoteIp: '10.0.0.20', connectedAt: new Date().toISOString(), lastVersion: '1.0.0', lastHostname: 'edge-01', lastPlatform: 'linux', lastArch: 'x64', lastRemoteIp: '10.0.0.20', lastConnectedAt: new Date().toISOString(), lastDisconnectedAt: null, lastDisconnectReason: null, lastOfflineReason: null, lastOfflineAt: null, heartbeatAgeMs: 500, versionStatus: 'current', minimumSupportedVersion: '1.0.0' }
const initialAgents = [
  { ...base, id: 1, name: 'Notebook VPN Ana', online: true, agentType: 'PROXY_AGENT', agentMode: 'USER_BOUND', version: '1.0.0', tlsMode: 'verified', owner: { id: 9, name: 'Ana', email: 'ana@example.test' } },
  { ...base, id: 2, name: 'Gateway Filial SP', online: true, agentType: 'PROXY_AGENT', agentMode: 'SERVICE_BOUND', version: '0.9.0', versionStatus: 'outdated', tlsMode: 'insecure', heartbeatAgeMs: 70_000, isDefault: true, owner: { id: 9, name: 'Infra', email: 'infra@example.test' } },
  { ...base, id: 3, name: 'Conector Datacenter', online: false, agentType: 'PRIVATE_ACCESS_CONNECTOR', agentMode: 'SERVICE_BOUND', version: null, tlsMode: null, heartbeatAgeMs: null, siteName: 'DC-01', environment: 'Produção', privateAccess: { allowedCidrs: ['10.20.0.0/16'], allowedPorts: [22] }, lastDisconnectReason: 'ws closed (1006)', owner: { id: 9, name: 'Infra', email: 'infra@example.test' } },
  { ...base, id: 4, name: 'Agente antigo', online: false, active: false, revokedAt: new Date().toISOString(), agentType: 'PROXY_AGENT', agentMode: 'USER_BOUND', version: '0.8.0', tlsMode: null, heartbeatAgeMs: null, owner: { id: 9, name: 'Ana', email: 'ana@example.test' } },
]

async function main() {
  const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH
  const browser = CDP_URL ? await chromium.connectOverCDP(CDP_URL) : await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) })
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } })
  const state = { agents: structuredClone(initialAgents), created: null, freshCalls: 0, testCalls: 0, createPayload: null, impactCalls: 0, maintenanceCalls: 0, historyCalls: 0, downloadCalls: 0 }
  await context.addInitScript(({ auth, theme }) => {
    localStorage.setItem('na_access_token', auth)
    localStorage.setItem('na_refresh_token', 'agents-harness')
    localStorage.setItem('na_ui_theme_mode', theme)
    localStorage.setItem('nodeaccess_locale', 'pt-BR')
  }, { auth: token(), theme: UI_THEME })

  await context.route('**/api/v1/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    let status = 200
    let body = []
    if (path === '/api/v1/features') body = { agentsLicensed: true }
    else if (/\/api\/v1\/agents\/\d+\/impact$/.test(path)) { state.impactCalls++; body = { hostCount: 3, activeSessionCount: 1, online: true, safeToRevoke: false } }
    else if (/\/api\/v1\/agents\/\d+\/history$/.test(path)) { state.historyCalls++; body = { reconnects: 2, disconnects: 1, events: [{ action: 'agent_connected', createdAt: new Date().toISOString() }] } }
    else if (/\/api\/v1\/agents\/\d+\/maintenance$/.test(path)) { state.maintenanceCalls++; body = { maintenanceMode: true, activeConnections: 1 } }
    else if (/\/api\/v1\/agents\/\d+\/rotate-token$/.test(path)) body = { token: 'na_agent_rotated_once' }
    else if (/\/api\/v1\/agents\/\d+\/pool$/.test(path)) body = { poolName: 'filial-sp', priority: 10 }
    else if (path === '/api/v1/agents/downloads') { state.downloadCalls++; body = [
      { platform: 'windows_msi', fileName: 'NodeAccessAgent.msi', available: true, downloadUrl: '/api/v1/agents/download/windows_msi', kind: 'installer', recommended: true, version: '1.0.0' },
      { platform: 'windows', fileName: 'nodeaccess-agent.exe', available: true, downloadUrl: '/api/v1/agents/download/windows' },
      { platform: 'linux', fileName: 'nodeaccess-agent-linux', available: true, downloadUrl: '/api/v1/agents/download/linux' },
      { platform: 'macos', fileName: 'nodeaccess-agent-macos', available: false, downloadUrl: '/api/v1/agents/download/macos' },
    ] }
    else if (path === '/api/v1/agents' && request.method() === 'POST') {
      state.createPayload = request.postDataJSON()
      state.created = { ...base, id: 5, name: state.createPayload.name, online: false, agentType: state.createPayload.agentType, agentMode: state.createPayload.agentMode, version: null, tlsMode: null, heartbeatAgeMs: null, owner: { id: 9, name: 'Admin', email: 'admin@example.test' } }
      state.agents.unshift(state.created)
      body = { agent: { id: 5, name: state.created.name, agentType: state.created.agentType, agentMode: state.created.agentMode, createdAt: state.created.createdAt }, token: 'na_agent_once_secret' }
    } else if (path === '/api/v1/agents') {
      if (request.url().includes('fresh') || state.created) state.freshCalls++
      if (state.created && state.freshCalls >= 2) { state.created.online = true; state.created.version = '1.0.0'; state.created.versionStatus = 'current'; state.created.tlsMode = 'verified'; state.created.heartbeatAgeMs = 100 }
      body = state.agents
      if (state.failList) { status = 503; body = { message: 'test backend unavailable' } }
    } else if (path === '/api/v1/hosts') body = { data: [{ id: 21, name: 'DB privado', ip: '10.20.1.10', port: 22, accessProtocol: 'ssh', sshUser: 'admin', authType: 'password', connectionMode: 'agent_tenant_fallback', groupId: null, pemKeyId: null, bastionId: null, tags: [] }], total: 1, page: 1, limit: 200, totalPages: 1 }
    else if (path === '/api/v1/hosts/test-connection') {
      state.testCalls++
      if (state.testCalls === 1) body = { success: false, latencyMs: null, message: 'Agent timeout conectando 10.20.1.10:22', route: 'agent', failureStep: 'agent' }
      else body = { success: true, latencyMs: 87, message: 'Conectividade confirmada via Gateway Filial SP', route: 'agent', failureStep: null }
    } else if (path === '/api/v1/settings') body = { tenant: { id: 7, name: 'Acme', slug: 'acme' }, license: { maxUsers: 20, maxHosts: 100, activeUsers: 2, registeredHosts: 1, featureEntitlements: { agents: true }, integrationEntitlements: {} }, sessionLimits: {}, passwordPolicy: {}, tenantSettings: {}, jitAccess: {}, sharedSessions: {} }
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  })

  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(20_000)
  await page.goto(`${FRONTEND}/agents?agentsHarness=${Date.now()}`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('agent-status-summary').waitFor()
  await page.getByText('Agente pessoal', { exact: true }).first().waitFor()
  await page.getByText('Agente compartilhado', { exact: true }).first().waitFor()
  await page.getByText('Conector de rede privada', { exact: true }).first().waitFor()
  await page.getByText(/TLS sem validação/i).waitFor()
  if (await page.getByText(/Download do agente|Install script/i).count()) throw new Error('Documentação avançada continuou poluindo o fluxo principal')

  const offlineCard = page.locator('[data-agent-row]').filter({ hasText: 'Conector Datacenter' })
  await offlineCard.getByRole('button', { name: 'Ver detalhes' }).click()
  await offlineCard.getByTestId('agent-connection-diagnostic').getByText(/causa exata não foi confirmada/).waitFor()
  await offlineCard.screenshot({ path: `/tmp/nodeaccess-agent-diagnostics-${UI_THEME}.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('[data-app-sidebar]')?.getBoundingClientRect().width <= 60)
  const diagnosticBox = await offlineCard.getByTestId('agent-connection-diagnostic').evaluate(el => ({ width: el.getBoundingClientRect().width, scroll: el.scrollWidth, client: el.clientWidth }))
  if (diagnosticBox.width < 200 || diagnosticBox.width > 390 || diagnosticBox.scroll > diagnosticBox.client + 1) throw new Error('Diagnostic overflows mobile')
  await offlineCard.getByTestId('agent-connection-diagnostic').screenshot({ path: `/tmp/nodeaccess-agent-diagnostics-mobile-${UI_THEME}.png` })
  await page.setViewportSize({ width: 1440, height: 960 })
  await offlineCard.getByRole('button', { name: 'Ocultar detalhes' }).click()

  state.failList = true
  await page.getByTestId('agent-status-stale').waitFor({ timeout: 15000 })
  if (await page.getByText(/Notebook VPN Ana:.*interrompida/).count()) throw new Error('API failure was treated as agent outage')
  state.failList = false
  state.agents[0].online = false
  state.agents[0].lastOfflineReason = 'HEARTBEAT_TIMEOUT'
  state.agents[0].lastOfflineAt = new Date().toISOString()
  await page.getByText('Notebook VPN Ana: O agente deixou de responder.', { exact: true }).waitFor({ timeout: 15000 })
  state.agents[0].online = true
  await page.getByText(/1 agente reconectado/).waitFor({ timeout: 15000 })
  await page.getByTestId('agent-status-stale').waitFor({ state: 'hidden' })

  const agentSearch = page.getByLabel('Buscar agentes').locator('input')
  await agentSearch.fill('Datacenter')
  await page.getByText('Conector Datacenter', { exact: true }).waitFor()
  if (await page.getByText('Notebook VPN Ana', { exact: true }).count()) throw new Error('Busca não filtrou agentes')
  await agentSearch.fill('')
  await page.getByTestId('agent-status-summary').getByText('Precisam de atenção').click()
  await page.getByText('Gateway Filial SP', { exact: true }).waitFor()
  if (await page.getByText('Notebook VPN Ana', { exact: true }).count()) throw new Error('Filtro de saúde não foi aplicado')
  await page.getByTestId('agent-status-summary').getByText('Todos').click()

  const gatewayCard = page.locator('[data-agent-row]').filter({ hasText: 'Gateway Filial SP' })
  await gatewayCard.getByRole('button', { name: 'Ver detalhes' }).click()
  await gatewayCard.locator('[data-agent-diagnostics]').waitFor()
  await gatewayCard.getByText('v0.9.0', { exact: true }).last().waitFor()
  await gatewayCard.getByText('Diagnóstico guiado', { exact: true }).waitFor()
  await gatewayCard.getByRole('button', { name: 'Ver uso e impacto' }).click()
  await gatewayCard.getByText(/3 hosts usam este agente.*1 sessão/).waitFor()
  await gatewayCard.getByRole('button', { name: 'Carregar histórico' }).click()
  await gatewayCard.getByText(/2 conexões/).waitFor()
  await gatewayCard.getByRole('button', { name: 'Pausar novas conexões' }).click()

  await page.getByTestId('agent-install-cta').click()
  const createForm = page.locator('[data-agent-create-form]')
  await createForm.waitFor()
  await createForm.locator('input').last().fill('Agente QA')
  await createForm.getByRole('button', { name: /Criar|Create/ }).click()
  const tokenModal = page.locator('.n-modal:visible').filter({ hasText: /Agente criado|Agent created/ })
  await tokenModal.waitFor()
  await tokenModal.getByTestId('agent-enrollment-token').waitFor()
  if (await tokenModal.getByTestId('agent-enrollment-command').count()) throw new Error('MSI must not show a command')
  if (await tokenModal.getByTestId('agent-command-mode').count()) throw new Error('MSI must not show CLI execution modes')
  await page.evaluate(() => { window.__copiedToken = ''; navigator.clipboard.writeText = async text => { window.__copiedToken = text } })
  await tokenModal.getByTestId('agent-copy-token').click()
  if (await page.evaluate(() => window.__copiedToken) !== 'na_agent_once_secret') throw new Error('Token copy failed')
  await tokenModal.getByText('na_agent_once_secret', { exact: true }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  const tokenGeometry = await tokenModal.evaluate(el => ({ width: el.getBoundingClientRect().width, scroll: el.scrollWidth, client: el.clientWidth }))
  if (tokenGeometry.width > 390 || tokenGeometry.scroll > tokenGeometry.client + 1) throw new Error('Token modal overflows mobile viewport')
  await page.setViewportSize({ width: 1440, height: 960 })
  const msiOption = tokenModal.getByTestId('windows-msi-option')
  if (!await msiOption.count()) throw new Error(`MSI ausente. downloads=${state.downloadCalls}; platforms=${await tokenModal.getAttribute('data-download-platforms')}; modal=${await tokenModal.innerText()}`)
  await msiOption.waitFor()
  await msiOption.getByText(/Recomendado|Recommended/).waitFor()
  const msiDownload = tokenModal.getByTestId('windows-msi-download')
  if (await msiDownload.getAttribute('href') !== '/api/v1/agents/download/windows_msi') throw new Error('Download MSI não aponta para o artefato publicado')
  if (await tokenModal.getByTestId('agent-binary-download').count()) throw new Error('EXE concorreu visualmente com o MSI recomendado')
  await tokenModal.getByTestId('windows-exe-toggle').click()
  await tokenModal.getByTestId('agent-binary-download').waitFor()
  if (await tokenModal.getByTestId('windows-msi-option').count()) throw new Error('Installer and CLI compete')
  await tokenModal.getByTestId('agent-enrollment-command').waitFor()
  await tokenModal.getByText(/install\/windows/).waitFor()
  await tokenModal.getByTestId('windows-exe-toggle').click()
  if (await tokenModal.getByTestId('agent-enrollment-command').count()) throw new Error('Command remains after returning to installer')
  await tokenModal.getByTestId('windows-exe-toggle').click()
  await tokenModal.getByText(/Instalar como serviço|Install as service/i).click()
  await tokenModal.getByText(/install\/windows.*-Service/).waitFor()
  await tokenModal.getByText('Linux', { exact: true }).click()
  await tokenModal.getByText(/--service/).waitFor()
  await tokenModal.getByRole('button', { name: /Validar|Validate/ }).click()
  await tokenModal.getByTestId('agent-connection-status').getByText(/pronto|ready|conectado|connected/i).waitFor()
  if (state.createPayload?.agentType !== 'PROXY_AGENT' || state.createPayload?.agentMode !== 'USER_BOUND') throw new Error(`Finalidade criada incorretamente: ${JSON.stringify(state.createPayload)}`)
  await tokenModal.getByRole('button', { name: /Concluir configuração|Finish setup/ }).click()

  const onlineCard = page.locator('[data-agent-row]').filter({ hasText: 'Notebook VPN Ana' })
  await onlineCard.getByRole('button', { name: /Testar|Test/ }).click()
  const testModal = page.locator('.n-modal:visible').filter({ hasText: 'Notebook VPN Ana' })
  await testModal.locator('.n-select').click()
  await page.getByText(/DB privado/).last().click()
  await testModal.getByRole('button', { name: /Testar|Test/, exact: true }).click()
  await testModal.getByText(/Falhou|Failed|Erro ao testar|Error testing/i).waitFor()
  await testModal.getByRole('button', { name: /Testar|Test/, exact: true }).click()
  await testModal.getByText(/87ms/).waitFor()

  await page.setViewportSize({ width: 390, height: 844 })
  await testModal.getByRole('button', { name: /Cancelar|Cancel/ }).click()
  const pageGeometry = await page.locator('body').evaluate(element => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, background: getComputedStyle(element).backgroundColor }))
  if (pageGeometry.scrollWidth > pageGeometry.clientWidth + 1) throw new Error(`Tela possui overflow horizontal no mobile: ${JSON.stringify(pageGeometry)}`)
  if (/transparent|rgba\([^)]*,\s*0\)/.test(pageGeometry.background)) throw new Error(`Fundo transparente: ${JSON.stringify(pageGeometry)}`)
  await page.getByTestId('agent-install-cta').click()
  const mobileCreateModal = page.locator('[data-agent-create-form]')
  await mobileCreateModal.waitFor()
  const modalGeometry = await mobileCreateModal.evaluate(element => ({ scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, rect: element.getBoundingClientRect().toJSON() }))
  if (modalGeometry.scrollWidth > modalGeometry.clientWidth + 1 || modalGeometry.rect.width > 390) throw new Error(`Modal de agente excede viewport mobile: ${JSON.stringify(modalGeometry)}`)
  if (errors.length) throw new Error(`Erros de browser: ${errors.join(' | ')}`)

  if (state.impactCalls !== 1 || state.historyCalls !== 1 || state.maintenanceCalls !== 1) throw new Error(`Operações não exercitadas: ${JSON.stringify(state)}`)
  fs.writeFileSync(`/tmp/nodeaccess-agent-diagnostics-${UI_THEME}.json`, JSON.stringify({ ok: true, scenarios: ['offline unknown cause', 'mobile diagnostic', 'API unavailable is not agent offline', 'heartbeat loss notification', 'recovery notification', 'onboarding', 'host failure and success', 'history', 'maintenance'], errors }))
  console.log(JSON.stringify({ ok: true, theme: UI_THEME, cdp: !!CDP_URL, msi: true, agents: state.agents.length, freshCalls: state.freshCalls, testCalls: state.testCalls, impactCalls: state.impactCalls, maintenanceCalls: state.maintenanceCalls, historyCalls: state.historyCalls, geometry: pageGeometry, modalGeometry }))
  await context.close()
  await browser.close()
}

main().catch(error => { console.error(error); process.exit(1) })
