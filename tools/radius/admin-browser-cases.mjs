import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { root, ensure, prepareBrowserCase, launchBrowserCase, browserControls, recoveryLogin, closeBrowserCase, browserFailureCategory, safeHttpStatus } from './browser-case-helpers.mjs'

const require = createRequire(new URL('../../apps/backend/package.json', import.meta.url))
const speakeasy = require('speakeasy')
const checks = [], screenshots = []
let stage = 'configuration'
let httpStatus
function diagnose(nextStage, status) { stage = nextStage; httpStatus = safeHttpStatus(status) }
const resources = { externalRequestsBlocked: 0 }
async function main() {
  const { c, artifacts, db } = await prepareBrowserCase(resources)
  const { context, page, pageErrors } = await launchBrowserCase(c, resources)
  const { response, input, api, save } = browserControls(c, page)
  async function capture(name) {
    const target = page.getByTestId('radius-integration-card')
    await target.scrollIntoViewIfNeeded()
    const destination = path.join(artifacts, `admin-${name}.png`)
    if (name.startsWith('mobile')) {
      // Capture the actual scroll viewport; an element taller than the nested
      // scroll container yields clipped pixels even in an element screenshot.
      if (name === 'mobile-enabled') await target.evaluate(element => element.scrollIntoView({ block: 'start' }))
      else await input('test-password').scrollIntoViewIfNeeded()
      await page.screenshot({ path: destination, animations: 'disabled', mask: [target.locator('input:visible'), page.locator('.sidebar-user-trigger:visible')], maskColor: '#777777' })
    } else await target.screenshot({ path: destination, animations: 'disabled', mask: [target.locator('input')], maskColor: '#777777' })
    screenshots.push(path.relative(root, destination))
  }
  stage = 'recovery-login'
  await recoveryLogin(c, page, response)
  let pending
  stage = 'initial-configuration'
  pending = response('integrations/radius', 'GET'); await page.goto(`${c.browserUrl}/admin/integrations?section=radius`)
  const initial = await (await pending).json(); ensure(initial.source === 'none' && !initial.hasSecret && initial.labUdpAllowed === true)
  await page.getByTestId('radius-integration-card').waitFor()
  checks.push('admin-empty-configuration-recovery-login')
  await page.getByLabel('Transporte', { exact: true }).selectOption('udp')
  await input('address').fill(c.radiusAddress)
  await input('port').fill(String(c.radiusPort))
  await input('timeout').fill(String(c.radiusTimeoutMs ?? 3000))
  await input('secret').fill(c.radiusSecret)
  stage = 'save-disabled'
  const saved = await save(); ensure(!saved.enabled && saved.hasSecret && saved.source === 'database' && !JSON.stringify(saved).includes(c.radiusSecret))
  const row = await db.integration.findUnique({ where: { tenantId_provider: { tenantId: c.tenantId, provider: 'radius' } } })
  ensure(row && !row.config.includes(c.radiusSecret))
  checks.push('admin-save-disabled-encrypted-secret-not-returned')
  for (const accepted of [true, false]) {
    stage = accepted ? 'diagnostic-accept' : 'diagnostic-reject'
    await input('test-username').fill(c.username)
    await input('test-password').fill(accepted ? c.password : randomBytes(24).toString('hex'))
    pending = response('integrations/radius/test-authentication'); await page.getByRole('button', { name: 'Testar credenciais', exact: true }).click()
    const tested = await pending; ensure(tested.status() === 200 && (await tested.json()).status === (accepted ? 'accepted' : 'rejected'))
    await page.waitForFunction(() => document.querySelector('input[aria-label="Senha de teste"]')?.value === '')
    checks.push(`admin-real-diagnostic-${accepted ? 'accept' : 'reject'}-clears-password`)
  }
  stage = 'enable'
  await page.getByLabel('Habilitar login RADIUS', { exact: true }).click(); ensure((await save(true)).enabled)
  pending = response('integrations/radius', 'GET'); await page.reload(); ensure((await (await pending).json()).enabled)
  ensure(await input('secret').inputValue() === '')
  await capture('desktop-enabled')
  await page.setViewportSize({ width: 390, height: 844 }); await capture('mobile-enabled')
  await capture('mobile-diagnostic')
  ensure(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await page.setViewportSize({ width: 1365, height: 1000 })
  checks.push('admin-enable-reload-secret-masked-responsive')
  stage = 'database-radius-login'
  const login = await api('auth/login', { email: c.username, password: c.password, tenantSlug: c.tenantSlug })
  ensure(login.status === 200 && login.body.tempToken && !login.body.accessToken)
  const session = await api('auth/verify-totp', { setupToken: login.body.tempToken, token: speakeasy.totp({ secret: c.totpSecret, encoding: 'base32' }) })
  ensure(session.status === 200 && session.body.refreshToken)
  ensure((await api('integrations/radius', undefined, session.body.accessToken)).status === 403)
  checks.push('admin-db-config-real-radius-mfa-nonadmin-forbidden')
  diagnose('disable-toggle')
  await page.getByLabel('Habilitar login RADIUS', { exact: true }).click()
  diagnose('disable-save')
  ensure(!(await save(true, (step, status) => diagnose(`disable-save-${step}`, status))).enabled)
  diagnose('disable-policy')
  const policy = await db.tenantAuthPolicy.findUnique({ where: { tenantId: c.tenantId } }); ensure(policy.localLoginEnabled === false)
  diagnose('disable-refresh')
  const refreshed = await api('auth/refresh', { refreshToken: session.body.refreshToken })
  diagnose('disable-refresh', refreshed.status); ensure(refreshed.status === 401)
  diagnose('disable-reload')
  pending = response('integrations/radius', 'GET'); await page.reload()
  const reloaded = await pending; diagnose('disable-reload', reloaded.status()); ensure(reloaded.status() === 200)
  checks.push('admin-disable-revokes-user-refresh-preserves-recovery-and-policy')
  ensure(pageErrors() === 0); checks.push('admin-no-uncaught-page-errors')
  await context.close()
}
let report, deadline
try {
  await Promise.race([main(), new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('DEADLINE')), 150000) })])
  report = { passed: true, checks, screenshots }
} catch (error) { report = { passed: false, failure: stage, errorCategory: browserFailureCategory(error), ...(httpStatus === undefined ? {} : { httpStatus }), checks, screenshots }; process.exitCode = 1 }
finally { clearTimeout(deadline); await closeBrowserCase(resources) }
report.browserClosed = !resources.browser || !resources.browser.isConnected()
report.chromiumVersion = resources.chromiumVersion; report.externalRequestsBlocked = resources.externalRequestsBlocked
report.workspaceTemporaryDirectory = stage !== 'configuration'
process.stdout.write(JSON.stringify(report) + '\n')
