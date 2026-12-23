import { readFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createHmac, randomBytes } from 'node:crypto'
import { isIPv4 } from 'node:net'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { tmpdir } from 'node:os'

const require = createRequire(new URL('../../apps/backend/package.json', import.meta.url))
const { chromium } = require('playwright')
const Redis = require('ioredis')
const jwt = require('jsonwebtoken')
const speakeasy = require('speakeasy')
const root = fileURLToPath(new URL('../../', import.meta.url))
const rejectedMessage = 'Não foi possível entrar. Verifique as credenciais ou use o método de acesso permitido pela organização.'
let stage = 'configuration', browser, redis, heldRequest, chromiumVersion = null, externalRequestsBlocked = 0
const checks = [], screenshots = [], lateUnauthorizedResponses = []
function ensure(condition) { if (!condition) throw new Error('CHECK_FAILED') }
function privateEndpoint(value, protocol, loopbackOnly = false) {
  const url = new URL(value), octets = url.hostname.split('.').map(Number)
  ensure(url.protocol === protocol && isIPv4(url.hostname))
  ensure(octets[0] === 127 || (!loopbackOnly && (octets[0] === 10 || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    || (octets[0] === 192 && octets[1] === 168))))
  return url
}
async function main() {
  ensure(process.env.RADIUS_FULLSTACK_CASES_FILE)
  ensure(path.resolve(tmpdir()) === path.dirname(path.resolve(process.env.RADIUS_FULLSTACK_CASES_FILE)))
  ensure(path.resolve(tmpdir()).startsWith(path.join(root, '.tmp') + path.sep))
  const c = JSON.parse(await readFile(process.env.RADIUS_FULLSTACK_CASES_FILE, 'utf8'))
  const mode = process.argv[2]
  ensure(['normal', 'outage'].includes(mode))
  privateEndpoint(c.browserUrl, 'http:', true); privateEndpoint(c.redisUrl, 'redis:')
  ensure(/^radius-lab-[a-z0-9-]+$/.test(c.tenantSlug) && c.username.endsWith('@example.test'))
  const artifacts = path.resolve(c.browserArtifactsDir)
  ensure(artifacts.startsWith(path.join(root, '.tmp') + path.sep))
  await mkdir(artifacts, { recursive: true, mode: 0o700 })
  redis = new Redis(c.redisUrl, { password: c.redisPassword, lazyConnect: true, maxRetriesPerRequest: 1,
    connectTimeout: 5000, retryStrategy: () => null })
  redis.on('error', () => {})
  await redis.connect()
  // Only the exact synthetic identity is reset. No global flush or wildcard deletion.
  const identity = createHmac('sha256', c.jwtSecret).update(`nodeaccess:auth-rate:${c.tenantSlug}:${c.username}`).digest('hex').slice(0, 32)
  await redis.del(`auth:rate:login:identity:${identity}`)
  stage = 'browser-launch'
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined })
  chromiumVersion = browser.version()
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, locale: 'pt-BR', serviceWorkers: 'block' })
  const allowedOrigin = new URL(c.browserUrl).origin
  await context.route('**/*', route => {
    const target = new URL(route.request().url())
    if (target.protocol === 'ws:') target.protocol = 'http:'
    if (target.origin === allowedOrigin) return route.continue()
    externalRequestsBlocked++
    return route.abort('blockedbyclient')
  })
  await context.addInitScript(() => {
    localStorage.setItem('nodeaccess_locale', 'pt-BR')
    window.__radiusLabExpiredEvents = 0
    window.addEventListener('na:session-expired', () => { window.__radiusLabExpiredEvents++ })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  let pageErrors = 0
  page.on('pageerror', () => { pageErrors++ })
  const storage = () => page.evaluate(() => ({ access: localStorage.getItem('na_access_token'),
    refresh: localStorage.getItem('na_refresh_token'), pending: sessionStorage.getItem('na_temp_auth_token') }))
  const sessionKeys = async () => (await redis.keys('refresh:*')).sort().join(',') + '|' + (await redis.keys('login-session:*')).sort().join(',')
  const noTokens = async () => { const tokens = await storage(); ensure(!tokens.access && !tokens.refresh && !tokens.pending) }
  const responseTo = route => page.waitForResponse(response => new URL(response.url()).pathname === `/api/v1/auth/${route}` && response.request().method() === 'POST')
  const latePath = '/api/v1/settings/manual'
  let pausedBackground
  async function pauseBackgroundBeforeLoginCompletes() {
    ensure(!pausedBackground && !heldRequest)
    const matcher = url => url.origin === allowedOrigin && url.pathname === latePath
    let captured
    const ready = new Promise(resolve => { captured = resolve })
    const handler = route => {
      if (route.request().method() !== 'GET' || heldRequest) return route.fallback()
      // Keep the actual Axios request and its original Authorization header intact.
      // The backend has not received it yet. No fake response or token is injected.
      heldRequest = route
      captured()
    }
    pausedBackground = { matcher, handler, ready }
    await context.route(matcher, handler)
  }
  async function waitForPausedBackground() {
    let timer
    try {
      await Promise.race([pausedBackground.ready, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('BACKGROUND_REQUEST_NOT_CAPTURED')), 20_000)
      })])
    } finally { clearTimeout(timer) }
    ensure(heldRequest)
  }
  async function screenshot(name) {
    const filename = `${mode}-${name}.png`
    // URL changes precede Vue's rendered transition. Callers first await the target
    // controls, then let layout paint; finish finite CSS animations for the capture.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.screenshot({ path: path.join(artifacts, filename), fullPage: false, animations: 'disabled',
      mask: [page.locator('input'), page.locator('.identity-email, .identity-tenant, .step-email, .sidebar-user-trigger, canvas, img[alt*="QR"]')], maskColor: '#777777' })
    screenshots.push(path.relative(root, path.join(artifacts, filename)))
  }
  async function begin(email) {
    await page.goto(`${c.browserUrl}/auth/login`)
    await page.locator('input').first().fill(email)
    const lookup = responseTo('lookup-tenant')
    await page.locator('button[type="submit"]').click()
    ensure((await lookup).status() === 200)
    await page.locator('input[type="password"]').waitFor()
  }
  async function password(value) {
    await page.locator('input[type="password"]').fill(value)
    const response = responseTo('login')
    await page.locator('button[type="submit"]').click()
    return response
  }
  async function rejectPassword(value) {
    const before = await sessionKeys(), response = await password(value)
    ensure(response.status() === 401)
    await page.getByText(rejectedMessage, { exact: true }).waitFor()
    await page.locator('button[type="submit"]:not(.n-button--loading):not([disabled])').waitFor()
    await noTokens(); ensure(await sessionKeys() === before)
    ensure(new URL(page.url()).pathname === '/auth/login')
  }
  async function pending(value, method) {
    const before = await sessionKeys(), response = await password(value)
    ensure(response.status() === 200)
    await page.waitForURL(url => url.pathname === '/auth/verify-totp')
    await page.getByText('Verificação em dois fatores', { exact: true }).waitFor()
    await page.locator('input[inputmode="numeric"]:not([readonly])').waitFor()
    await page.locator('input[type="password"]').waitFor({ state: 'hidden' })
    const tokens = await storage(), payload = jwt.verify(tokens.pending, c.jwtSecret)
    ensure(!tokens.access && !tokens.refresh && payload.stage === 'mfa_pending' && payload.authMethod === method && payload.tenantId === c.tenantId)
    ensure(await sessionKeys() === before)
  }
  async function code(value) {
    const input = page.locator('input[inputmode="numeric"]')
    await input.fill('')
    const response = responseTo('verify-totp')
    await input.fill(value) // Six digits trigger the real view's automatic submit.
    return response
  }
  async function authenticate(secret, method, userId) {
    await pauseBackgroundBeforeLoginCompletes()
    const response = await code(speakeasy.totp({ secret, encoding: 'base32' }))
    ensure(response.status() === 200)
    await page.waitForURL(url => url.pathname === '/hosts')
    await page.locator('.sidebar-user-trigger').waitFor()
    await page.locator('.hosts-content').waitFor()
    const tokens = await storage(), refresh = jwt.verify(tokens.refresh, c.jwtSecret), access = jwt.verify(tokens.access, c.jwtSecret)
    ensure(!tokens.pending && refresh.stage === 'refresh' && refresh.authMethod === method && refresh.sub === String(userId))
    ensure(access.stage === 'authenticated' && access.sub === String(userId) && access.tenantId === c.tenantId)
    ensure(await redis.get(`refresh:${refresh.jti}`) === String(c.tenantId) && await redis.ttl(`refresh:${refresh.jti}`) > 0)
    const metadata = JSON.parse(await redis.get(`login-session:${refresh.jti}`) || 'null')
    ensure(metadata?.userId === userId && metadata?.authMethod === method && metadata?.tenantId === c.tenantId)
    await waitForPausedBackground()
    return refresh.jti
  }
  async function logout(jti) {
    await page.locator('.sidebar-user-trigger').hover()
    const response = responseTo('logout')
    await page.getByText('Sair', { exact: true }).click()
    ensure((await response).status() === 204)
    await page.waitForURL(url => url.pathname === '/auth/login')
    await page.locator('input[inputmode="email"]').waitFor()
    await page.locator('.sidebar-user-trigger').waitFor({ state: 'hidden' })
    await noTokens()
    ensure(await redis.exists(`refresh:${jti}`) === 0 && await redis.exists(`login-session:${jti}`) === 0)
    const late = { route: latePath, capturedBeforeLogout: !!heldRequest, logoutStatus: 204,
      releasedAfterStorageClear: true, releasedAfterRedisRevocation: true, status: null }
    lateUnauthorizedResponses.push(late)
    ensure(heldRequest)
    stage = mode === 'normal' ? 'logout-late-unauthorized' : 'recovery-logout-late-unauthorized'
    const lateResponse = page.waitForResponse(response => response.request() === heldRequest.request())
    const originalRequest = heldRequest
    await originalRequest.continue()
    const returned = await lateResponse
    const returnedStatus = returned.status()
    late.status = returnedStatus
    ensure(returnedStatus === 401)
    await returned.finished()
    heldRequest = undefined
    await context.unroute(pausedBackground.matcher, pausedBackground.handler)
    pausedBackground = undefined
    // Let the browser deliver the real XHR response and Vue paint its effects.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    ensure(await page.evaluate(() => window.__radiusLabExpiredEvents) === 0)
    ensure(await page.getByText('Sua sessão expirou. Faça login novamente.', { exact: true }).count() === 0)
    await noTokens()
    ensure(await redis.exists(`refresh:${jti}`) === 0 && await redis.exists(`login-session:${jti}`) === 0)
    late.noExpiredEvent = true
    late.noExpiredToast = true
    checks.push(`browser-${mode}-real-late-401-after-logout-no-expired-toast`)
  }
  if (mode === 'normal') {
    stage = 'wrong-password'
    await begin(c.username); await rejectPassword(randomBytes(24).toString('hex'))
    await screenshot('password-rejected')
    checks.push('browser-radius-reject-generic-visible-error-no-session')
    stage = 'radius-mfa'
    await pending(c.password, 'radius'); await screenshot('mfa-required')
    checks.push('browser-radius-accept-only-pending-mfa')
    stage = 'invalid-totp'
    let invalid = 0
    while (speakeasy.totp.verify({ secret: c.totpSecret, encoding: 'base32', token: String(invalid).padStart(6, '0'), window: 1 })) invalid++
    const before = await sessionKeys()
    ensure((await code(String(invalid).padStart(6, '0'))).status() === 403)
    await page.locator('.n-alert').waitFor()
    await page.locator('input[inputmode="numeric"]:not([readonly])').waitFor()
    await page.locator('.n-button--loading').waitFor({ state: 'hidden' })
    const tokens = await storage(); ensure(!tokens.access && !tokens.refresh && tokens.pending)
    ensure(await sessionKeys() === before)
    await screenshot('invalid-totp'); checks.push('browser-invalid-totp-visible-error-no-session')
    stage = 'valid-totp'
    const jti = await authenticate(c.totpSecret, 'radius', c.userId)
    await screenshot('authenticated'); checks.push('browser-radius-totp-hosts-real-jwt-and-redis')
    stage = 'logout'
    await logout(jti); await screenshot('logged-out')
    checks.push('browser-logout-clears-storage-and-revokes-redis-session')
  } else {
    stage = 'outage'
    await begin(c.username); await rejectPassword(c.recoveryPassword)
    await screenshot('unavailable'); checks.push('browser-radius-outage-generic-error-no-local-fallback')
    stage = 'recovery-mfa'
    await begin(c.recoveryEmail); await pending(c.recoveryPassword, 'break_glass')
    await screenshot('recovery-mfa'); checks.push('browser-break-glass-still-requires-mfa-during-outage')
    stage = 'recovery-authenticated'
    const jti = await authenticate(c.recoveryTotpSecret, 'break_glass', c.recoveryId)
    await screenshot('recovery-authenticated'); checks.push('browser-local-recovery-authenticated-during-radius-outage')
    stage = 'file-managed-radius-admin'
    const adminPage = await context.newPage()
    adminPage.on('pageerror', () => { pageErrors++ })
    const configResponse = adminPage.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/integrations/radius' && response.request().method() === 'GET')
    await adminPage.goto(`${c.browserUrl}/admin/integrations?section=radius`)
    stage = 'file-admin-response'
    const configured = await configResponse
    stage = `file-admin-status-${configured.status()}`
    ensure(configured.status() === 200)
    const publicConfig = await configured.json()
    ensure(publicConfig.source === 'file' && publicConfig.readOnly && publicConfig.hasSecret)
    const card = adminPage.getByTestId('radius-integration-card')
    stage = 'file-admin-card'
    await card.waitFor()
    stage = 'file-admin-readonly-input'
    ensure(await card.getByLabel('Endereço IPv4 privado', { exact: true }).isDisabled())
    ensure(await card.getByRole('button', { name: 'Salvar configuração', exact: true }).count() === 0)
    await card.screenshot({ path: path.join(artifacts, 'outage-admin-readonly.png'), animations: 'disabled',
      mask: [card.locator('input')], maskColor: '#777777' })
    screenshots.push(path.relative(root, path.join(artifacts, 'outage-admin-readonly.png')))
    checks.push('browser-file-managed-radius-read-only')
    stage = 'file-admin-diagnostic'
    await card.getByLabel('Usuário RADIUS de teste', { exact: true }).fill(c.username)
    await card.getByLabel('Senha de teste', { exact: true }).fill(c.password)
    const testResponse = adminPage.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/integrations/radius/test-authentication')
    await card.getByRole('button', { name: 'Testar credenciais', exact: true }).click()
    const diagnosed = await testResponse
    ensure(diagnosed.status() === 200 && (await diagnosed.json()).status === 'unavailable')
    await adminPage.waitForFunction(() => document.querySelector('input[aria-label="Senha de teste"]')?.value === '')
    checks.push('browser-radius-admin-unavailable-clears-test-password')
    await adminPage.close()
    stage = 'recovery-logout'
    await logout(jti); await screenshot('recovery-logged-out')
    checks.push('browser-recovery-logout-revokes-own-session')
  }
  stage = 'browser-errors'
  ensure(pageErrors === 0)
  checks.push('browser-no-uncaught-page-errors')
  await context.close()
}
let report, deadline
try {
  await Promise.race([main(), new Promise((_, reject) => {
    deadline = setTimeout(() => { stage = 'browser-deadline'; reject(new Error('DEADLINE')) }, 120_000)
  })])
  report = { passed: true, checks, screenshots }
} catch {
  // Browser/Redis/JWT exception text can carry private URLs, values or API bodies.
  report = { passed: false, failure: stage, checks, screenshots }
  process.exitCode = 1
} finally {
  clearTimeout(deadline)
  await heldRequest?.abort('aborted').catch(() => {})
  await browser?.close().catch(() => {})
  redis?.disconnect()
}
report.browserClosed = !browser || !browser.isConnected()
report.chromiumVersion = chromiumVersion
report.externalRequestsBlocked = externalRequestsBlocked
report.lateUnauthorizedResponses = lateUnauthorizedResponses
report.workspaceTemporaryDirectory = stage !== 'configuration'
report.passed = report.passed && report.browserClosed
if (!report.passed) process.exitCode = 1
process.stdout.write(JSON.stringify(report) + '\n')
