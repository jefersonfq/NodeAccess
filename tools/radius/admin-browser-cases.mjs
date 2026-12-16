import { readFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createHmac, randomBytes } from 'node:crypto'
import { isIPv4 } from 'node:net'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import path from 'node:path'

const require = createRequire(new URL('../../apps/backend/package.json', import.meta.url))
const { chromium } = require('playwright')
const { PrismaClient } = require('@prisma/client')
const Redis = require('ioredis')
const speakeasy = require('speakeasy')
const root = fileURLToPath(new URL('../../', import.meta.url))
const checks = [], screenshots = []
let stage = 'configuration', browser, db, redis, chromiumVersion, externalRequestsBlocked = 0
function ensure(value) { if (!value) throw new Error('CHECK_FAILED') }
function privateUrl(value, protocol) {
  const url = new URL(value), [a, b] = url.hostname.split('.').map(Number)
  ensure(url.protocol === protocol && isIPv4(url.hostname) && (a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)))
  return url
}
async function main() {
  const file = process.env.RADIUS_FULLSTACK_CASES_FILE
  ensure(file && path.dirname(path.resolve(file)) === path.resolve(tmpdir()) && path.resolve(tmpdir()).startsWith(path.join(root, '.tmp') + path.sep))
  const c = JSON.parse(await readFile(file, 'utf8'))
  ensure(privateUrl(c.browserUrl, 'http:').hostname === '127.0.0.1')
  privateUrl(c.baseUrl, 'http:')
  ensure(privateUrl(c.databaseUrl, 'mysql:').pathname.startsWith('/nodeaccess_radius_'))
  const artifacts = path.resolve(c.browserArtifactsDir)
  ensure(artifacts.startsWith(path.join(root, '.tmp') + path.sep))
  await mkdir(artifacts, { recursive: true, mode: 0o700 })
  db = new PrismaClient({ datasources: { db: { url: c.databaseUrl } }, log: [] })
  ensure(/^radius-lab-[a-z0-9-]+$/.test(c.tenantSlug) && c.username.endsWith('@example.test') && c.recoveryEmail.endsWith('@example.test'))
  ensure((await db.tenant.findUnique({ where: { id: c.tenantId } }))?.slug === c.tenantSlug)
  const reset = await db.user.updateMany({ where: { tenantId: c.tenantId, id: c.userId, email: c.username },
    data: { failedLoginAttempts: 0, lockedUntil: null } })
  ensure(reset.count === 1)
  privateUrl(c.redisUrl, 'redis:')
  redis = new Redis(c.redisUrl, { password: c.redisPassword, lazyConnect: true, maxRetriesPerRequest: 1,
    connectTimeout: 5000, retryStrategy: () => null })
  redis.on('error', () => {})
  await redis.connect()
  for (const email of [c.username, c.recoveryEmail]) {
    const identity = createHmac('sha256', c.jwtSecret).update(`nodeaccess:auth-rate:${c.tenantSlug}:${email.toLowerCase()}`).digest('hex').slice(0, 32)
    await redis.del(`auth:rate:login:identity:${identity}`)
  }
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined })
  chromiumVersion = browser.version()
  const context = await browser.newContext({ viewport: { width: 1365, height: 1000 }, locale: 'pt-BR', serviceWorkers: 'block' })
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === new URL(c.browserUrl).origin) return route.continue()
    externalRequestsBlocked++; return route.abort()
  })
  await context.addInitScript(() => localStorage.setItem('nodeaccess_locale', 'pt-BR'))
  const page = await context.newPage(); page.setDefaultTimeout(20000)
  let pageErrors = 0
  page.on('pageerror', () => { pageErrors++ })
  const response = (suffix, method = 'POST') => page.waitForResponse(r => new URL(r.url()).pathname === `/api/v1/${suffix}` && r.request().method() === method)
  const labels = { address: 'Endereço IPv4 privado', port: 'Porta do servidor', timeout: 'Tempo limite (ms)', secret: 'Segredo compartilhado', 'test-username': 'Usuário RADIUS de teste', 'test-password': 'Senha de teste' }
  const input = name => page.getByLabel(labels[name], { exact: true })
  const api = async (suffix, body, token) => {
    const r = await fetch(`${c.baseUrl}/api/v1/${suffix}`, { method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000) })
    return { status: r.status, body: await r.json() }
  }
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
  async function save(confirm = false) {
    const pending = response('integrations/radius', 'PUT')
    await page.getByTestId('radius-integration-card').getByRole('button', { name: 'Salvar configuração', exact: true }).click()
    if (confirm) await page.getByRole('button', { name: 'Confirmar e salvar', exact: true }).click()
    const result = await pending; ensure(result.status() === 200)
    return result.json()
  }
  stage = 'recovery-login'
  await page.goto(`${c.browserUrl}/auth/login`)
  await page.locator('input').first().fill(c.recoveryEmail)
  let pending = response('auth/lookup-tenant'); await page.locator('button[type="submit"]').click(); ensure((await pending).status() === 200)
  await page.locator('input[type="password"]').fill(c.recoveryPassword)
  pending = response('auth/login'); await page.locator('button[type="submit"]').click(); ensure((await pending).status() === 200)
  await page.waitForURL(url => url.pathname === '/auth/verify-totp')
  pending = response('auth/verify-totp')
  await page.locator('input[inputmode="numeric"]').fill(speakeasy.totp({ secret: c.recoveryTotpSecret, encoding: 'base32' }))
  ensure((await pending).status() === 200); await page.waitForURL(url => url.pathname === '/hosts')
  stage = 'initial-configuration'
  pending = response('integrations/radius', 'GET'); await page.goto(`${c.browserUrl}/admin/integrations`)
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
  stage = 'disable'
  await page.getByLabel('Habilitar login RADIUS', { exact: true }).click(); ensure(!(await save(true)).enabled)
  const policy = await db.tenantAuthPolicy.findUnique({ where: { tenantId: c.tenantId } }); ensure(policy.localLoginEnabled === false)
  ensure((await api('auth/refresh', { refreshToken: session.body.refreshToken })).status === 401)
  pending = response('integrations/radius', 'GET'); await page.reload(); ensure((await pending).status() === 200)
  checks.push('admin-disable-revokes-user-refresh-preserves-recovery-and-policy')
  ensure(pageErrors === 0); checks.push('admin-no-uncaught-page-errors')
  await context.close()
}
let report, deadline
try {
  await Promise.race([main(), new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('DEADLINE')), 150000) })])
  report = { passed: true, checks, screenshots }
} catch { report = { passed: false, failure: stage, checks, screenshots }; process.exitCode = 1 }
finally { clearTimeout(deadline); await browser?.close().catch(() => {}); await db?.$disconnect().catch(() => {}); redis?.disconnect() }
report.browserClosed = !browser || !browser.isConnected()
report.chromiumVersion = chromiumVersion; report.externalRequestsBlocked = externalRequestsBlocked
report.workspaceTemporaryDirectory = stage !== 'configuration'
process.stdout.write(JSON.stringify(report) + '\n')
