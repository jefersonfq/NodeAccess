const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const FRONTEND = process.env.FRONTEND_BASE || 'http://127.0.0.1:5197'
async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/chromium-browser' })
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    await context.addInitScript(() => {
      localStorage.setItem('nodeaccess_locale', 'en')
      localStorage.setItem('na_access_token', `${btoa('{}')}.${btoa(JSON.stringify({ sub: '1', userId: 1, tenantId: 7, role: 'admin', name: 'Admin', stage: 'authenticated', exp: Math.floor(Date.now()/1000)+3600 }))}.test`)
      localStorage.setItem('na_refresh_token', 'test')
    })
    const template = { id: 8, hostId: 7, hostName: 'Forward host', hostIp: 'forward.example.test', hostConnectionMode: 'AUTO', description: 'Internal app', localPort: 8080, remoteHost: '127.0.0.1', remotePort: 80, bindAddress: '127.0.0.1', autoStart: false, webEnabled: false, webProtocol: 'http' }
    const tunnel = {
      ...template, id: 'live-1', userId: 1, tenantId: 7, portForwardingId: template.id,
      localPort: 24000, requestedLocalPort: template.localPort, assignedLocalPort: 24000,
      usedPortFallback: true, connectionMethod: 'user_agent', createdAt: new Date().toISOString(),
    }
    let templates = [template], live = [tunnel], releaseTest, releaseRequest
    const requested = new Promise(resolve => { releaseRequest = resolve })
    let failClose = false
    const actions = []
    await context.route('**/api/v1/**', async route => {
      const path = new URL(route.request().url()).pathname.slice('/api/v1/'.length)
      const method = route.request().method()
      let json = []
      if (path === 'features') json = { portForwardingLicensed: true, sharedSessions: { expiryMinutes: [5], maxExpiryMinutes: 5 } }
      if (path === 'settings') json = { tenant: { id: 7, name: 'Test' }, license: { hasKey: true, featureEntitlements: {}, integrationEntitlements: {} } }
      if (path === 'hosts') json = { data: [{ id: 7, name: 'Forward host', ip: template.hostIp, accessProtocol: 'ssh' }], total: 1 }
      if (path === 'forwardings') json = templates
      if (path === 'tunnels') json = live
      if (path === 'forwardings/7/8' && method === 'PATCH') {
        json = { ...template, ...route.request().postDataJSON() }
        templates = [json]
      }
      if (path === 'tunnels/test') {
        releaseRequest(route.request().postDataJSON())
        await new Promise(resolve => { releaseTest = resolve })
        json = { success: true, latencyMs: 12, connectionMethod: 'user_agent', message: 'OLD_TARGET_ACCEPTED' }
      }
      if (method === 'DELETE') {
        actions.push(path)
        if (path === 'forwardings/7/8') templates = []
        if (path === 'tunnels/live-1' && failClose) {
          failClose = false
          return route.fulfill({ status: 503, json: { message: 'Close unavailable' } })
        }
        if (path === 'tunnels/live-1') live = []
        return route.fulfill({ status: 204 })
      }
      await route.fulfill({ json })
    })
    const page = await context.newPage()
    await require('../coverage/playwright-coverage.cjs').attachBrowserCoverage(page, browser)
    page.setDefaultTimeout(10000)
    const button = name => page.getByRole('button', { name, exact: true })
    await page.goto(FRONTEND + '/forwardings')
    const menu = page.locator('[data-tunnel-row] [data-row-menu]')
    const choose = async name => { await menu.click(); await page.locator('.n-dropdown-option').filter({ hasText: name }).last().click() }
    await menu.waitFor({ timeout: 20000 })
    await page.mouse.move(0, 0)
    await menu.focus()
    await page.waitForFunction(() => {
      for (let node = document.activeElement; node; node = node.parentElement) {
        if (Number(getComputedStyle(node).opacity) === 0) return false
      }
      return true
    })
    assert.match(await page.locator('body').innerText(), /Automatic/)
    assert.match(await page.locator('body').innerText(), /Server.*127\.0\.0\.1:24000/i)
    assert.match(await page.locator('[data-tunnel-row]').innerText(), /User agent/i)

    // Hold the HTTP response until the new form values have been rendered.
    await choose('Edit')
    const target = page.getByPlaceholder('e.g. 127.0.0.1 or 10.0.0.25')
    const pending = page.waitForRequest('**/tunnels/test')
    await button('Test target').click()
    await pending
    assert.equal((await requested).remoteHost, template.remoteHost)
    await target.fill('another.example')
    const response = page.waitForResponse('**/tunnels/test')
    releaseTest()
    await (await response).finished()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await page.getByText('OLD_TARGET_ACCEPTED').count(), 0)
    assert.equal(await page.getByText('Internal destination is reachable.', { exact: true }).count(), 0)
    const active = page.locator('[data-active-tunnel]')
    await button('Save').click()
    await active.waitFor()
    assert.equal(templates[0].remoteHost, 'another.example')
    assert.equal(live[0].remoteHost, template.remoteHost)
    await button('Open').waitFor()
    await active.getByRole('button', { name: 'Close', exact: true }).waitFor()
    templates = [template]
    await page.reload()
    await menu.waitFor()

    // Hit testing also catches clipped controls inside overflow:hidden ancestors.
    await page.setViewportSize({ width: 390, height: 844 })
    for (const [name, control] of [['Close', button('Close')], ['Publish on my computer', button('Publish on my computer')], ['Menu', menu]]) {
      await control.scrollIntoViewIfNeeded()
      const box = await control.boundingBox()
      assert.ok(box && box.x >= 0 && box.x + box.width <= 390, name + ' clipped on mobile')
      await control.click({ trial: true })
    }
    await choose('Delete')
    await button('Cancel').click()
    assert.deepEqual(actions, [])
    await choose('Delete')
    await button('Keep running').click()
    await active.waitFor()
    assert.deepEqual(actions, ['forwardings/7/8'])
    await active.getByRole('button', { name: 'Close', exact: true }).click()
    await active.waitFor({ state: 'hidden' })
    assert.deepEqual(actions, ['forwardings/7/8', 'tunnels/live-1'])
    live = [tunnel]
    templates = [template]
    failClose = true
    actions.length = 0
    await page.reload()
    await choose('Delete')
    await button('Delete and close').click()
    await page.getByText('Deletion could not be completed.', { exact: false }).waitFor()
    assert.deepEqual(actions, ['tunnels/live-1'])
    assert.equal(templates.length, 1)
    assert.equal(live.length, 1)
    await button('Delete and close').click()
    await menu.waitFor({ state: 'hidden' })
    assert.deepEqual(actions, ['tunnels/live-1', 'tunnels/live-1', 'forwardings/7/8'])
    console.log('PASS: keyboard, route, server endpoint, stale target, mobile actions, edit, cancel, preserve, close failure and retry')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
