#!/usr/bin/env node
// NA-0226 — browser validation of connected devices (profile, new-device notice, admin report and
// superadmin aggregate) with synthetic API responses; never creates a real session.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { navigationFixture } = require('./sonar-flow-fixtures.cjs')
const { chromium } = require('playwright')
const { artifactPath } = require('../shared/private-artifacts.cjs')
const { attachBrowserCoverage } = require('../coverage/playwright-coverage.cjs')

const FRONTEND = (process.env.FRONTEND_BASE || 'http://127.0.0.1:5173').replace(/\/$/, '')
const REPORT_PATH = process.env.REPORT_PATH || artifactPath('nodeaccess-connected-devices.json')
const HASH = 'f'.repeat(64)
const iso = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000).toISOString()
const session = (ref, ip, current = false) => ({ ref, authMethod: 'local', ip, lastIp: ip, userAgent: 'Synthetic', createdAt: Date.now() - 3_600_000, lastSeenAt: Date.now() - 60_000, current, deviceId: null })
const device = (id, browser, os, ip, sessions, current = false) => ({
  id, label: null, browser, os, firstSeenAt: iso(60 * 24 * 10), lastSeenAt: iso(5), firstIp: ip, lastIp: ip,
  lastAuthMethod: 'local', loginCount: 3, current, sessions,
})

function token({ role = 'admin', platform = false } = {}) {
  const now = Math.floor(Date.now() / 1000)
  const payload = { sub: '1', userId: 1, tenantId: 7, role, name: 'Ana Admin', email: 'ana@example.test', stage: 'authenticated', isPlatformAdmin: platform, iat: now, exp: now + 3600 }
  return `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.harness`
}

function api(calls) {
  const mine = () => ({
    currentDeviceId: 1,
    devices: [
      device(1, 'Chrome', 'Linux', '203.0.113.10', [session('a'.repeat(32), '203.0.113.10', true)], true),
      device(2, 'Firefox', 'Windows', '198.51.100.20', [session('b'.repeat(32), '198.51.100.20'), session('c'.repeat(32), '198.51.100.21')]),
      device(3, 'Safari', 'macOS', '192.0.2.30', []),
    ],
    otherSessions: [session('d'.repeat(32), '192.0.2.99')],
  })
  const row = (deviceId, userName, isNew) => ({
    deviceId, userId: deviceId, userName, userEmail: `${userName.split(' ')[0].toLowerCase()}@example.test`, browser: 'Chrome', os: 'Linux', label: null,
    firstSeenAt: iso(600), lastSeenAt: iso(10), lastIp: '203.0.113.5', lastAuthMethod: 'oidc', loginCount: 4, isNew, activeSessions: 1, extensions: 1,
  })
  return async (route) => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/v1', '')
    const method = request.method()
    let body = {}
    if (path === '/auth/me/devices') body = mine()
    else if (path === '/auth/me/device-alerts') body = { alerts: calls.acknowledged ? [] : [device(2, 'Firefox', 'Windows', '198.51.100.20', [])] }
    else if (['/hosts/sidebar-bootstrap', '/hosts', '/inventory'].includes(path)) body = navigationFixture(url.pathname)
    else if (path === '/reports/devices') {
      calls.reportQueries.push(Object.fromEntries(url.searchParams))
      const rows = [row(11, 'Bruno Operador', true), row(12, '=Carla Suporte', false)].filter(r => url.searchParams.get('onlyNew') !== 'true' || r.isNew)
      body = { summary: { usersWithDevices: 2, activeDevices: 2, newDevices: 1, usersWithManyDevices: 0 }, rows, total: rows.length }
    } else if (path === '/platform/devices/summary') {
      body = { periodDays: 30, tenants: [{ tenantId: 7, tenantName: 'Tenant Sintético', usersWithDevices: 5, activeDevices: 8, newDevices: 2, usersWithManyDevices: 1 }], newPerDay: [{ day: iso(0).slice(0, 10), total: 2 }] }
    } else if (path === '/features') body = {}
    if (method !== 'GET') {
      calls.mutations.push(`${method} ${path}${request.postData() && request.postData() !== '{}' ? ' ' + request.postData() : ''}`)
      if (/acknowledge$/.test(path)) calls.acknowledged = true
      body = { revoked: 2 }
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  }
}

const DESKTOP_VIEWPORT = Object.freeze({ width: 1440, height: 900 })

async function open(browser, path, auth, viewport = DESKTOP_VIEWPORT) {
  const calls = { mutations: [], reportQueries: [], acknowledged: false }
  const context = await browser.newContext({ viewport, acceptDownloads: true })
  await context.addInitScript((authToken) => {
    localStorage.setItem('na_access_token', authToken)
    localStorage.setItem('na_refresh_token', 'connected-devices-harness')
    localStorage.setItem('nodeaccess_locale', 'pt-BR')
    // Keeps the exported CSV text: snap Chromium saves downloads in a private /tmp the harness cannot read.
    const create = URL.createObjectURL.bind(URL)
    window.__exports = []
    URL.createObjectURL = (blob) => { void blob.text().then(text => window.__exports.push(text)); return create(blob) }
  }, auth)
  await context.route('**/api/v1/**', api(calls))
  const page = await context.newPage()
  // Opt-in (BROWSER_COVERAGE_DIR): the Sonar coverage run collects the Vue code this flow exercises.
  await attachBrowserCoverage(page, browser)
  page.setDefaultTimeout(20_000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  // Instrumented cold starts also compile the application modules in Vite.
  await page.goto(FRONTEND + path, { timeout: 45_000 })
  return { context, page, calls, errors }
}

async function confirmDialog(page, name) {
  await page.locator('.n-dialog').getByRole('button', { name, exact: true }).click()
  await page.locator('.n-dialog').waitFor({ state: 'detached' })
}

async function profileFlow(browser) {
  const { context, page, calls, errors } = await open(browser, '/profile', token({ role: 'operator' }))
  // New-device notice: floating, "it was me" acknowledges it.
  const notice = page.getByTestId('new-device-alert')
  await notice.getByText('Novo acesso à sua conta').waitFor()
  assert.match(await notice.innerText(), /Firefox · Windows/)
  await page.getByTestId('new-device-alert-me').click()
  await notice.waitFor({ state: 'detached' })
  assert.ok(calls.mutations.includes('POST /auth/me/devices/2/acknowledge'))

  const list = page.getByTestId('connected-devices')
  await page.getByTestId('profile-connected-apps').waitFor()
  const appsUnavailable = await page.getByTestId('profile-connected-apps-unavailable').count()
  await list.getByText('Este dispositivo').waitFor()
  assert.equal(await page.getByTestId('connected-device-disconnect-1').count(), 0, 'current device cannot be disconnected here')
  assert.equal(await page.getByTestId('connected-device-forget-1').count(), 0)
  assert.equal(await page.getByTestId('connected-device-disconnect-3').count(), 0, 'no session, nothing to disconnect')

  await page.getByTestId('connected-device-disconnect-2').click()
  await page.locator('.n-dialog').getByText('Firefox · Windows', { exact: false }).waitFor()
  await confirmDialog(page, 'Desconectar')
  await page.getByText('Dispositivo desconectado.').waitFor()
  assert.ok(calls.mutations.includes(`DELETE /auth/me/login-sessions/${'b'.repeat(32)}`))
  assert.ok(calls.mutations.includes(`DELETE /auth/me/login-sessions/${'c'.repeat(32)}`))

  await page.getByTestId('connected-device-rename-3').click()
  await page.getByTestId('connected-device-rename-input').locator('input').fill('Notebook do trabalho')
  await page.getByTestId('connected-device-rename-save').click()
  await page.getByText('Nome do dispositivo salvo.').waitFor()
  assert.ok(calls.mutations.includes('PATCH /auth/me/devices/3 {"label":"Notebook do trabalho"}'))

  await page.getByTestId('connected-device-forget-3').click()
  await confirmDialog(page, 'Esquecer')
  await page.getByText('Dispositivo esquecido.').waitFor()
  assert.ok(calls.mutations.includes('POST /auth/me/devices/3/forget'))

  await page.getByTestId('connected-devices-revoke-others').click()
  await confirmDialog(page, 'Desconectar os outros dispositivos')
  await page.getByText('Outros dispositivos desconectados.').waitFor()
  assert.ok(calls.mutations.includes('POST /auth/me/login-sessions/revoke-others'))

  assert.equal((await page.content()).includes(HASH), false)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(250)
  const overflow = await list.evaluate(el => el.scrollWidth - el.clientWidth)
  assert.ok(overflow <= 1, `profile list overflows on mobile by ${overflow}px`)
  await page.screenshot({ path: artifactPath('nodeaccess-connected-devices-profile-mobile.png'), fullPage: false })
  await context.close()
  return { notice: true, connectedAppsCard: true, appsUnavailableHint: appsUnavailable === 1, disconnectDevice: true, rename: true, forget: true, revokeOthers: true, mobileOverflow: overflow, errors }
}

async function notMeFlow(browser) {
  // The coverage server reserves / for a static fixture. Open the router's landing page directly.
  const { context, page, calls, errors } = await open(browser, '/dashboard', token({ role: 'operator' }))
  await page.getByTestId('new-device-alert-not-me').click()
  await page.waitForURL(/\/profile$/)
  assert.ok(calls.mutations.includes('POST /auth/me/devices/2/forget'))
  await context.close()
  return { notMeForgetsAndOpensProfile: true, errors }
}

async function reportFlow(browser) {
  const { context, page, calls, errors } = await open(browser, '/admin/reports/devices', token())
  const report = page.getByTestId('device-report')
  await report.getByText('Bruno Operador').waitFor()
  assert.match(await page.getByTestId('device-report-card-new').innerText(), /1/)
  await report.getByText('Todos os métodos', { exact: true }).waitFor()
  const forget = await page.getByTestId('device-report-forget-11').boundingBox()
  const tableBox = await report.locator('.n-data-table').boundingBox()
  assert.ok(forget && forget.x + forget.width <= tableBox.x + tableBox.width + 1, 'row actions stay visible without scrolling')
  await page.getByTestId('device-report-export').click()
  await page.waitForFunction(() => window.__exports.length > 0)
  const csv = await page.evaluate(() => window.__exports[0])
  assert.ok(csv.includes('"Bruno Operador"') && csv.includes(`"'=Carla Suporte"`), 'CSV has rows and neutralises formulas')
  assert.equal(/jti|hash|[0-9a-f]{64}/i.test(csv), false, 'CSV carries no token or hash')

  await page.getByTestId('device-report-only-new').click()
  await page.waitForTimeout(400)
  if (!calls.reportQueries.some(q => q.onlyNew === 'true')) await page.getByTestId('device-report-search').press('Enter')
  await page.waitForFunction(() => document.body.innerText.includes('Bruno Operador'))
  assert.ok(calls.reportQueries.some(q => q.onlyNew === 'true'), 'only-new filter reaches the API')

  await page.getByTestId('device-report-disconnect-11').click()
  await confirmDialog(page, 'Desconectar')
  await page.getByText('Sessões encerradas: 2.').waitFor()
  assert.ok(calls.mutations.includes('POST /reports/devices/11/disconnect'))
  await page.screenshot({ path: artifactPath('nodeaccess-connected-devices-report.png') })
  await context.close()
  return { report: true, csvSafe: true, onlyNew: true, adminDisconnect: true, errors }
}

async function operatorBlockedFlow(browser) {
  const { context, page, calls, errors } = await open(browser, '/admin/reports/devices', token({ role: 'operator' }))
  await page.waitForFunction(() => location.pathname === '/hosts')
  assert.equal(calls.reportQueries.length, 0)
  await context.close()
  return { operatorRedirected: true, redirectedTo: '/hosts', errors }
}

async function platformFlow(browser) {
  const { context, page, errors } = await open(browser, '/platform/devices', token({ platform: true }))
  const view = page.getByTestId('platform-devices')
  await view.getByText('Tenant Sintético').waitFor()
  const text = await view.innerText()
  assert.equal(/\b\d{1,3}(\.\d{1,3}){3}\b|Chrome|ana@example/.test(text), false, 'aggregate view has no IP, browser or user')
  await context.close()
  return { platformAggregateOnly: true, errors }
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/chromium-browser' })
  try {
    const result = { profile: await profileFlow(browser), notMe: await notMeFlow(browser), report: await reportFlow(browser), operator: await operatorBlockedFlow(browser), platform: await platformFlow(browser) }
    const errors = Object.values(result).flatMap(r => r.errors)
    fs.writeFileSync(REPORT_PATH, JSON.stringify({ ...result, errors }, null, 2))
    console.log(JSON.stringify({ ok: errors.length === 0, errors, report: REPORT_PATH }))
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
