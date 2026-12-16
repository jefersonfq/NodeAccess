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
  await db.integration.deleteMany({where:{tenantId:c.tenantId,provider:'radius'}})
  await db.tenantAuthPolicy.update({where:{tenantId:c.tenantId},data:{localLoginEnabled:false}})
  for(const [dimension,value] of [['tenant',String(c.tenantId)],['identity',c.tenantId+':'+c.recoveryId]]){
    const digest=createHmac('sha256',c.jwtSecret).update('nodeaccess:auth-rate:'+value).digest('hex').slice(0,32)
    await redis.del('auth:rate:radius_test:'+dimension+':'+digest)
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
    await page.waitForFunction(() => document.querySelectorAll('.n-message').length === 0)
    const target = page.getByTestId('radius-integration-card')
    await target.scrollIntoViewIfNeeded()
    const destination = path.join(artifacts, `admin-${name}.png`)
    if (name.startsWith('mobile')) {
      // Capture the actual scroll viewport; an element taller than the nested
      // scroll container yields clipped pixels even in an element screenshot.
      if (name === 'mobile-enabled') await target.evaluate(element => element.scrollIntoView({ block: 'start' }))
      else await input('test-password').scrollIntoViewIfNeeded()
      await page.screenshot({ path: destination, animations: 'disabled', mask: [target.locator('input:visible, textarea:visible'), page.locator('.sidebar-user-trigger:visible')], maskColor: '#777777' })
    } else {
      if (name === 'history') await target.getByRole('heading', { name: 'Histórico operacional', exact: true }).evaluate(element => element.scrollIntoView({ block: 'start' }))
      else await target.evaluate(element => element.scrollIntoView({ block: 'start' }))
      await page.screenshot({ path: destination, animations: 'disabled', mask: [target.locator('input:visible, textarea:visible'), page.locator('.sidebar-user-trigger:visible')], maskColor: '#777777' })
    }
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

  stage='configure-tls'
  pending=response('integrations/radius','GET');await page.goto(c.browserUrl+'/admin/integrations')
  ensure((await (await pending).json()).source==='none')
  const card=page.getByTestId('radius-integration-card'),field=name=>card.getByLabel(name,{exact:true})
  const adminToken=()=>page.evaluate(()=>localStorage.getItem('na_access_token'))
  async function history(){const r=await api('integrations/radius/history',undefined,await adminToken());ensure(r.status===200);return r.body.entries}
  async function diagnose(pw,expected){await input('test-username').fill(c.username);await input('test-password').fill(pw);const p=response('integrations/radius/test-authentication');await card.getByRole('button',{name:'Testar credenciais',exact:true}).click();const r=await p;ensure(r.status()===200 && (await r.json()).status===expected);await page.waitForFunction(()=>document.querySelector('input[aria-label="Senha de teste"]')?.value==='')}
  async function login(){const r=await api('auth/login',{email:c.username,password:c.password,tenantSlug:c.tenantSlug});ensure(r.status===200 && r.body.tempToken && !r.body.accessToken);const v=await api('auth/verify-totp',{setupToken:r.body.tempToken,token:speakeasy.totp({secret:c.totpSecret,encoding:'base32'})});ensure(v.status===200 && v.body.accessToken)}
  await field('Transporte').selectOption('tls');await input('address').fill(c.radiusAddress);await input('port').fill(String(c.radiusTlsPort))
  await field('Nome TLS do servidor').fill(c.radiusTls.serverName)
  await field('Certificado CA (PEM)').fill(c.radiusTls.caCert);await field('Certificado do cliente (PEM)').fill(c.radiusTls.clientCert);await field('Chave privada do cliente (PEM)').fill(c.radiusTls.clientKey)
  const cfg=await save();ensure(cfg.transport==='tls' && !cfg.enabled && !cfg.hasSecret && cfg.tls.hasClientKey)
  const row=await db.integration.findUnique({where:{tenantId_provider:{tenantId:c.tenantId,provider:'radius'}}});ensure(row && !row.config.includes('PRIVATE KEY') && !JSON.stringify(cfg).includes('BEGIN CERTIFICATE'))
  await diagnose(c.password,'accepted');checks.push('tls-disabled-config-encrypted-real-accept')
  await field('Habilitar login RADIUS').click();ensure((await save(true)).enabled);await login();checks.push('tls-login-requires-nodeaccess-mfa')
  await capture('tls-desktop')
  await page.setViewportSize({width:390,height:844});await capture('mobile-enabled');await capture('mobile-diagnostic');ensure(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.setViewportSize({width:1365,height:1000})
  stage='secondary-failover'
  await input('port').fill('20830');await field('IPv4 do servidor secundário').fill(c.radiusAddress);await field('Porta do servidor secundário').fill(String(c.radiusTlsPort));await field('Nome TLS do servidor secundário').fill(c.radiusTls.serverName);await save(true);await diagnose(c.password,'accepted')
  let events=await history();ensure(events.some(e=>e.endpoint==='primary'&&e.status==='unavailable')&&events.some(e=>e.endpoint==='secondary'&&e.status==='accepted'));checks.push('tls-unavailable-primary-secondary-accept')
  stage='reject-no-failover'
  await input('port').fill(String(c.radiusTlsPort));await field('Porta do servidor secundário').fill('20830');await save(true)
  const before=(await history()).length;await diagnose(randomBytes(24).toString('hex'),'rejected');events=await history();ensure(events.length===before+1 && events[0].endpoint==='primary' && events[0].status==='rejected')
  const serialized=JSON.stringify(events);ensure(!serialized.includes(c.username)&&!serialized.includes(c.password)&&!serialized.includes('BEGIN ')&&!serialized.includes(c.radiusAddress));checks.push('reject-no-failover-history-sanitized')
  pending=response('integrations/radius/history','GET');await card.getByRole('button',{name:'Atualizar histórico',exact:true}).click();ensure((await pending).status()===200)
  await card.locator('li').first().waitFor();await capture('history')
  stage='corrupt-config'
  await db.integration.update({where:{tenantId_provider:{tenantId:c.tenantId,provider:'radius'}},data:{config:'{invalid',enabled:true}})
  pending=response('integrations/radius','GET');await page.reload();const corrupt=await (await pending).json();ensure(corrupt.configurationState==='corrupt'&&corrupt.canRecover)
  await capture('recovery-corrupt')
  const rejected=async()=>ensure((await api('auth/login',{email:c.username,password:c.password,tenantSlug:c.tenantSlug})).status===401)
  await rejected()
  let recoveryCode
  async function recover(pw){recoveryCode=speakeasy.totp({secret:c.recoveryTotpSecret,encoding:'base32'});await field('Senha da conta de recuperação').fill(pw);await field('Código TOTP de recuperação').fill(recoveryCode);const p=response('integrations/radius/recover');await card.getByRole('button',{name:'Recuperar configuração RADIUS',exact:true}).click();await page.getByRole('button',{name:'Confirmar e salvar',exact:true}).click();return p}
  stage='recover-invalid-password';ensure((await recover(randomBytes(24).toString('hex'))).status()!==200)
  stage='recover-success';const recovered=await recover(c.recoveryPassword);ensure(recovered.status()===200 && (await recovered.json()).configurationState==='recovery');await rejected();checks.push('corrupt-recovery-reauth-keeps-login-blocked')
  ensure((await api('integrations/radius/recover',{password:c.recoveryPassword,token:recoveryCode},await adminToken())).status===401);checks.push('recovery-totp-replay-refused-real-redis')
  stage='reconfigure-after-recovery'
  await field('Transporte').selectOption('udp');await input('address').fill(c.radiusAddress);await input('port').fill(String(c.radiusPort));await input('secret').fill(c.radiusSecret);await save();await diagnose(c.password,'accepted');await rejected()
  await field('Habilitar login RADIUS').click();ensure((await save(true)).enabled);await login();checks.push('recovery-disabled-save-holds-login-until-activation')
  ensure(pageErrors === 0); checks.push('admin-no-uncaught-page-errors')
  await context.close()
}
let report, deadline
try {
  await Promise.race([main(), new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('DEADLINE')), 180000) })])
  report = { passed: true, checks, screenshots }
} catch { report = { passed: false, failure: stage, checks, screenshots }; process.exitCode = 1 }
finally { clearTimeout(deadline); await browser?.close().catch(() => {}); await db?.$disconnect().catch(() => {}); redis?.disconnect() }
report.browserClosed = !browser || !browser.isConnected()
report.chromiumVersion = chromiumVersion; report.externalRequestsBlocked = externalRequestsBlocked
report.workspaceTemporaryDirectory = stage !== 'configuration'
process.stdout.write(JSON.stringify(report) + '\n')
