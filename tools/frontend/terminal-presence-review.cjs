const assert = require('node:assert/strict')
const { artifactPath } = require('../shared/private-artifacts.cjs')

module.exports = async ({ page, host }) => {
  const rail = page.getByTestId('terminal-share-menu')
  const panel = page.locator('[data-terminal-presence-panel]')
  const notice = page.locator('[data-terminal-presence-notice]')
  const input = page.locator('.xterm-helper-textarea').first()
  const session = (id, userId, name, minutes = 12) => ({
    id, user: { id: userId, name, email: `user${userId}@example.test`, avatarUrl: null, avatarVersion: null },
    startedAt: new Date(Date.now() - minutes * 60_000).toISOString(), lastSeenAt: new Date().toISOString(),
    durationSeconds: minutes * 60, connectionMethod: 'direct', accessType: 'authenticated',
    clientIp: null, agentRemoteIp: null, agentNameSnapshot: null,
  })
  const own = session(99101, 1, 'Admin')
  const ana = session(99102, 2, 'Ana Exemplo')
  const secondAna = session(99103, 2, 'Ana Exemplo', 2)
  const bruno = session(99104, 3, 'Bruno Exemplo', 1)
  let sessions = [own]
  let fail = false
  let requests = 0
  await page.route('**/api/v1/sessions/access-map', async route => {
    requests++
    if (fail) {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Unavailable' }) })
      return
    }
    const users = new Set(sessions.map(item => item.user.id)).size
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      generatedAt: new Date().toISOString(), refreshAfterSeconds: 5,
      totals: { activeSessions: sessions.length, activeHosts: 1, uniqueUsers: users, concurrentHosts: 0 },
      hosts: [{
        host, activeSessions: sessions.length, uniqueUsers: users,
        oldestStartedAt: own.startedAt, lastStartedAt: sessions.at(-1)?.startedAt ?? own.startedAt,
        lastSeenAt: new Date().toISOString(), sessions,
      }],
    }) })
  })
  const waitRequest = async () => {
    const before = requests
    await page.waitForResponse('**/api/v1/sessions/access-map', { timeout: 12000 })
    assert.ok(requests > before, 'Presence polling must request the current host')
    await page.waitForTimeout(150)
  }
  // The badge counts only the other people and disappears when nobody else is connected.
  const waitOthers = async count => {
    const badge = page.locator('[data-terminal-presence-count]')
    if (!count) return badge.waitFor({ state: 'detached' })
    await badge.getByText(String(count), { exact: true }).waitFor()
  }
  await rail.waitFor()
  await waitRequest()
  await waitOthers(0)
  assert.equal(await notice.count(), 0, 'Initial snapshot must not announce existing users')
  const socketsBefore = await page.evaluate(() => window.__terminalExperience.sockets.length)
  const boxBefore = await page.locator('[data-terminal-container]').first().boundingBox()
  await input.focus()
  sessions = [own, ana]
  await notice.waitFor()
  assert.match(await notice.innerText(), /Ana Exemplo/)
  assert.ok(await input.evaluate(el => document.activeElement === el), 'Entry notice must preserve keyboard focus')
  assert.deepEqual(await page.locator('[data-terminal-container]').first().boundingBox(), boxBefore, 'Entry notice must not resize the terminal')
  await page.keyboard.type('presence-check')
  assert.ok((await page.evaluate(() => window.__terminalExperience.inputSent.join(''))).includes('presence-check'))
  await waitOthers(1)
  // Presence and sharing live in the same menu.
  await rail.click()
  await page.getByText('Mais 1 pessoa conectada', { exact: true }).click()
  await panel.waitFor()
  await rail.click()
  await page.getByText('Mais 1 pessoa conectada', { exact: true }).click()
  await panel.waitFor({ state: 'detached' })
  await page.screenshot({ path: artifactPath(`terminal-presence-${process.env.UI_THEME || 'dark'}-notice.png`) })
  await page.locator('[data-terminal-presence-open]').click()
  await panel.waitFor()
  await panel.locator('[data-terminal-presence-user="2"]').waitFor()
  assert.match(await panel.innerText(), /Você/)
  assert.match(await panel.innerText(), /14:|desde|Desde/)
  await page.mouse.move(400, 500)
  await page.waitForTimeout(400)
  await page.screenshot({ path: artifactPath(`terminal-presence-${process.env.UI_THEME || 'dark'}-desktop.png`) })
  sessions = [own, ana, secondAna]
  await waitRequest()
  await waitOthers(1)
  const anaGroup = panel.locator('[data-terminal-presence-user="2"]')
  assert.equal(await anaGroup.count(), 1, 'Multiple sessions must stay grouped under one person')
  if (await anaGroup.locator('summary').count()) await anaGroup.locator('summary').click()
  await panel.locator('[data-terminal-presence-session="99103"]').waitFor()
  assert.equal(await notice.count(), 0, 'Additional session from a present person must not announce a new person')

  sessions = [own]
  await waitRequest()
  await waitOthers(0)
  assert.equal(await panel.locator('[data-terminal-presence-user="2"]').count(), 0, 'Leaving users must disappear')
  fail = true
  await waitRequest()
  assert.match(await panel.innerText(), /atualizar|indisponível|indisponíveis/i)
  fail = false
  sessions = [own, bruno]
  await waitRequest()
  await panel.locator('[data-terminal-presence-user="3"]').waitFor()
  assert.equal(await notice.count(), 0, 'Recovery snapshot must not produce false entry announcements')

  sessions = [own, bruno, ana]
  await notice.waitFor()
  await notice.waitFor({ state: 'hidden', timeout: 8000 })
  assert.equal(await notice.count(), 0, 'Entry notice must expire automatically')
  sessions = [own, bruno, ana, session(99105, 4, 'Vera Exemplo')]
  await notice.waitFor()
  await page.locator('[data-terminal-presence-dismiss]').click()
  assert.equal(await notice.count(), 0, 'Dismiss must remove the notice')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  const mobileBox = await panel.boundingBox()
  assert.ok(mobileBox && mobileBox.x >= 0 && mobileBox.x + mobileBox.width <= 391, 'Presence panel must remain within the mobile viewport')
  await page.screenshot({ path: artifactPath(`terminal-presence-${process.env.UI_THEME || 'dark'}-mobile.png`) })
  assert.equal(await page.evaluate(() => window.__terminalExperience.sockets.length), socketsBefore, 'Presence UI must not open new SSH connections')
  assert.deepEqual(await page.evaluate(() => window.__terminalExperience.errors), [], 'No browser runtime errors')
  return {
    ok: true, initialSnapshotSilent: true, entryNotice: true, focusAndInputPreserved: true,
    noticeDoesNotResize: true, groupedSessions: true, departure: true, recoverySilent: true,
    autoDismiss: true, dismiss: true, mobile: true, noExtraSshConnections: true, requests,
  }
}
