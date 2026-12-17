import { readFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createHmac } from 'node:crypto'
import { isIPv4 } from 'node:net'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import path from 'node:path'

const require = createRequire(new URL('../../apps/backend/package.json', import.meta.url))
const { chromium } = require('playwright')
const { PrismaClient } = require('@prisma/client')
const Redis = require('ioredis')
const speakeasy = require('speakeasy')
export const root = fileURLToPath(new URL('../../', import.meta.url))
export function ensure(value) { if (!value) throw new Error('CHECK_FAILED') }
export function browserFailureCategory(error) {
  if (error?.message === 'CHECK_FAILED') return 'ASSERTION_FAILED'
  if (error?.message === 'DEADLINE') return 'CASE_DEADLINE'
  if (error?.name === 'TimeoutError') return 'OPERATION_TIMEOUT'
  if (error?.name === 'AbortError') return 'OPERATION_ABORTED'
  return 'BROWSER_OPERATION_FAILED'
}
export function safeHttpStatus(status) {
  return Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined
}
function privateUrl(value, protocol) {
  const url = new URL(value), [a, b] = url.hostname.split('.').map(Number)
  ensure(url.protocol === protocol && isIPv4(url.hostname) && (a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)))
  return url
}

export async function prepareBrowserCase(resources) {
  const file = process.env.RADIUS_FULLSTACK_CASES_FILE
  ensure(file && path.dirname(path.resolve(file)) === path.resolve(tmpdir()) && path.resolve(tmpdir()).startsWith(path.join(root, '.tmp') + path.sep))
  const c = JSON.parse(await readFile(file, 'utf8'))
  ensure(privateUrl(c.browserUrl, 'http:').hostname === '127.0.0.1')
  privateUrl(c.baseUrl, 'http:')
  ensure(privateUrl(c.databaseUrl, 'mysql:').pathname.startsWith('/nodeaccess_radius_'))
  const artifacts = path.resolve(c.browserArtifactsDir)
  ensure(artifacts.startsWith(path.join(root, '.tmp') + path.sep))
  await mkdir(artifacts, { recursive: true, mode: 0o700 })
  const db = resources.db = new PrismaClient({ datasources: { db: { url: c.databaseUrl } }, log: [] })
  ensure(/^radius-lab-[a-z0-9-]+$/.test(c.tenantSlug) && c.username.endsWith('@example.test') && c.recoveryEmail.endsWith('@example.test'))
  ensure((await db.tenant.findUnique({ where: { id: c.tenantId } }))?.slug === c.tenantSlug)
  const reset = await db.user.updateMany({ where: { tenantId: c.tenantId, id: c.userId, email: c.username },
    data: { failedLoginAttempts: 0, lockedUntil: null } })
  ensure(reset.count === 1)
  privateUrl(c.redisUrl, 'redis:')
  const redis = resources.redis = new Redis(c.redisUrl, { password: c.redisPassword, lazyConnect: true, maxRetriesPerRequest: 1,
    connectTimeout: 5000, retryStrategy: () => null })
  redis.on('error', () => {})
  await redis.connect()
  for (const email of [c.username, c.recoveryEmail]) {
    const identity = createHmac('sha256', c.jwtSecret).update(`nodeaccess:auth-rate:${c.tenantSlug}:${email.toLowerCase()}`).digest('hex').slice(0, 32)
    await redis.del(`auth:rate:login:identity:${identity}`)
  }
  return { c, artifacts, db, redis }
}

export async function launchBrowserCase(c, resources) {
  const browser = resources.browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined })
  resources.chromiumVersion = browser.version()
  const context = await browser.newContext({ viewport: { width: 1365, height: 1000 }, locale: 'pt-BR', serviceWorkers: 'block' })
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === new URL(c.browserUrl).origin) return route.continue()
    resources.externalRequestsBlocked++; return route.abort()
  })
  await context.addInitScript(() => localStorage.setItem('nodeaccess_locale', 'pt-BR'))
  const page = await context.newPage(); page.setDefaultTimeout(20000)
  let pageErrors = 0
  page.on('pageerror', () => { pageErrors++ })
  return { context, page, pageErrors: () => pageErrors }
}

export function browserControls(c, page) {
  const response = (suffix, method = 'POST') => page.waitForResponse(r => new URL(r.url()).pathname === `/api/v1/${suffix}` && r.request().method() === method)
  const labels = { address: 'Endereço IPv4 privado', port: 'Porta do servidor', timeout: 'Tempo limite (ms)', secret: 'Segredo compartilhado', 'test-username': 'Usuário RADIUS de teste', 'test-password': 'Senha de teste' }
  const input = name => page.getByLabel(labels[name], { exact: true })
  const api = async (suffix, body, token) => {
    const r = await fetch(`${c.baseUrl}/api/v1/${suffix}`, { method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000) })
    return { status: r.status, body: await r.json() }
  }
  async function save(confirm = false, diagnose = () => {}) {
    const pending = response('integrations/radius', 'PUT')
    diagnose('click')
    await page.getByTestId('radius-integration-card').getByRole('button', { name: 'Salvar configuração', exact: true }).click()
    if (confirm) { diagnose('confirm'); await page.getByRole('button', { name: 'Confirmar e salvar', exact: true }).click() }
    diagnose('put')
    const result = await pending; diagnose('put', safeHttpStatus(result.status())); ensure(result.status() === 200)
    return result.json()
  }
  return { response, input, api, save }
}

export async function recoveryLogin(c, page, response) {
  await page.goto(`${c.browserUrl}/auth/login`)
  await page.locator('input').first().fill(c.recoveryEmail)
  let pending = response('auth/lookup-tenant'); await page.locator('button[type="submit"]').click(); ensure((await pending).status() === 200)
  await page.locator('input[type="password"]').fill(c.recoveryPassword)
  pending = response('auth/login'); await page.locator('button[type="submit"]').click(); ensure((await pending).status() === 200)
  await page.waitForURL(url => url.pathname === '/auth/verify-totp')
  pending = response('auth/verify-totp')
  await page.locator('input[inputmode="numeric"]').fill(speakeasy.totp({ secret: c.recoveryTotpSecret, encoding: 'base32' }))
  ensure((await pending).status() === 200); await page.waitForURL(url => url.pathname === '/hosts')
}

export async function closeBrowserCase(resources) {
  await resources.browser?.close().catch(() => {})
  await resources.db?.$disconnect().catch(() => {})
  resources.redis?.disconnect()
}
