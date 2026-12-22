import { createRequire } from 'node:module'
import { createHmac, randomBytes } from 'node:crypto'
import path from 'node:path'
import { root, ensure, prepareBrowserCase, launchBrowserCase, browserControls, recoveryLogin, closeBrowserCase } from './browser-case-helpers.mjs'

const require = createRequire(new URL('../../apps/backend/package.json', import.meta.url))
const speakeasy = require('speakeasy')
const checks = [], screenshots = []
let stage = 'configuration'
const resources = { externalRequestsBlocked: 0 }
async function main() {
  const { c, artifacts, db, redis } = await prepareBrowserCase(resources)
  await db.integration.deleteMany({where:{tenantId:c.tenantId,provider:'radius'}})
  await db.tenantAuthPolicy.update({where:{tenantId:c.tenantId},data:{localLoginEnabled:false}})
  for(const [dimension,value] of [['tenant',String(c.tenantId)],['identity',c.tenantId+':'+c.recoveryId]]){
    const digest=createHmac('sha256',c.jwtSecret).update('nodeaccess:auth-rate:'+value).digest('hex').slice(0,32)
    await redis.del('auth:rate:radius_test:'+dimension+':'+digest)
  }
  const { context, page, pageErrors } = await launchBrowserCase(c, resources)
  const { response, input, api, save } = browserControls(c, page)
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
  stage = 'recovery-login'
  await recoveryLogin(c, page, response)
  let pending

  stage='configure-tls'
  pending=response('integrations/radius','GET');await page.goto(c.browserUrl+'/admin/integrations?section=radius')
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
  ensure(pageErrors() === 0); checks.push('admin-no-uncaught-page-errors')
  await context.close()
}
let report, deadline
try {
  await Promise.race([main(), new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('DEADLINE')), 180000) })])
  report = { passed: true, checks, screenshots }
} catch { report = { passed: false, failure: stage, checks, screenshots }; process.exitCode = 1 }
finally { clearTimeout(deadline); await closeBrowserCase(resources) }
report.browserClosed = !resources.browser || !resources.browser.isConnected()
report.chromiumVersion = resources.chromiumVersion; report.externalRequestsBlocked = resources.externalRequestsBlocked
report.workspaceTemporaryDirectory = stage !== 'configuration'
process.stdout.write(JSON.stringify(report) + '\n')
