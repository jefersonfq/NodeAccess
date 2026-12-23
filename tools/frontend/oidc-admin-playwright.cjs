#!/usr/bin/env node
const { chromium } = require('playwright')

const FRONTEND = (process.env.FRONTEND_BASE || 'http://127.0.0.1:5174').replace(/\/$/, '')
const EXECUTABLE_PATH = process.env.PLAYWRIGHT_EXECUTABLE_PATH || '/usr/bin/chromium-browser'

function fakeJwt() {
  const now = Math.floor(Date.now() / 1000)
  return `${Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: '11', userId: 11, tenantId: 7, role: 'admin', email: 'admin@example.test', name: 'Admin', stage: 'authenticated', iat: now, exp: now + 3600 })).toString('base64url')}.harness`
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: EXECUTABLE_PATH })
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await context.addInitScript((token) => {
    localStorage.setItem('na_access_token', token)
    localStorage.setItem('na_refresh_token', 'refresh')
  }, fakeJwt())
  const updates = []
  const policyUpdates = []
  const breakGlassValidations = []
  const revokedIdentities = []
  let identityLinks = [{
    id: 31,
    user: { id: 20, name: 'External User', email: 'user@example.test' },
    providerKey: 'oidc',
    issuer: 'https://login.example.test/tenant/v2.0',
    emailAtLink: 'user@example.test',
    active: true,
    revokedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }]
  const inactiveIntegration = {
    enabled: false, updatedAt: null, healthStatus: 'unknown', healthMessage: null, lastCheckedAt: null,
    readinessStatus: 'not_configured', operational: false, readinessMessage: null, healthExpiresAt: null,
  }
  const anomalies = []
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    let body
    if (path === '/api/v1/features') {
      body = { sessionAuditAiLicensed: false, localAiLicensed: false, integrationsLicensed: true, integrationProviders: { scim: true, onepassword: true, ldap: true, google: true } }
    } else if (path === '/api/v1/integrations/scim/config') {
      body = { enabled: false, tokenConfigured: false, tokenPrefix: null, rotatedAt: null }
    } else if (path === '/api/v1/session-audit-policy') {
      body = { enabled: false, mode: 'DISABLED', userIds: [], groupIds: [] }
    } else if (path === '/api/v1/settings') {
      body = {
        tenant: { id: 7, name: 'Example tenant', slug: 'example' },
        environment: { features: { sessionAudit: false, sessionAuditAiSummary: false, sessionAuditAiAutoSummary: false, localAi: false, nativeSshGateway: false } },
        license: { maxUsers: 100, maxHosts: null, activeUsers: 1, registeredHosts: 1, hasKey: true, multiConnect: false, sessionAuditEnabled: false, sessionAuditAiEnabled: false, sessionAuditAiProvider: 'automatic', sessionAuditAiAutoSummaryEnabled: false, featureEntitlements: {}, integrationEntitlements: {} },
        sessionLimits: { activeSessions: 0, maxPerUser: null, maxPerTenant: null },
        passwordPolicy: { minLength: 8, regex: '', description: '' },
        tenantSettings: { totpIssuer: 'NodeAccess', hostsDefaultView: 'home' },
        jitAccess: { enabled: true, expiryMinutes: [5, 10, 30], maxExpiryMinutes: 30, pinRequired: false },
        sharedSessions: { expiryMinutes: [5, 10, 30], maxExpiryMinutes: 30 },
      }
    } else if (path === '/api/v1/tenant-auth-policy/break-glass/validate') {
      breakGlassValidations.push(request.postDataJSON())
      body = { configured: true, userId: 20, email: 'rescue@example.test', validatedAt: new Date().toISOString() }
    } else if (path === '/api/v1/tenant-auth-policy/break-glass') {
      body = { configured: false, userId: null, email: null, validatedAt: null }
    } else if (path === '/api/v1/tenant-auth-policy' && request.method() === 'PUT') {
      const payload = request.postDataJSON()
      policyUpdates.push(payload)
      body = { requested: payload, effective: { ...payload, lockoutMaxAttempts: 10, lockoutDurationMinutes: 15, accessTokenMinutes: 15, refreshTokenDays: 7 }, enforcementEnabled: false, ssoRequiredEnforced: true, localLoginEnforced: true, emailTenantDiscoveryEnforced: true, lockoutPolicyEnforced: true, tokenLifetimeEnforced: true }
    } else if (path === '/api/v1/tenant-auth-policy') {
      const policy = { localLoginEnabled: true, ssoRequired: false, mfaRequired: true, jitProvisioningEnabled: false, automaticAccountLinkingEnabled: false, emailTenantDiscoveryEnabled: true, lockoutMaxAttempts: 5, lockoutDurationMinutes: 15, accessTokenMinutes: 15, refreshTokenDays: 7 }
      body = { requested: policy, effective: policy, enforcementEnabled: false, ssoRequiredEnforced: true, localLoginEnforced: true, emailTenantDiscoveryEnforced: true, lockoutPolicyEnforced: true, tokenLifetimeEnforced: true }
    } else if (path === '/api/v1/integrations/oidc/identities/31/revoke') {
      revokedIdentities.push(31)
      identityLinks = identityLinks.map((identity) => ({
        ...identity,
        active: false,
        revokedAt: new Date().toISOString(),
      }))
      body = { changed: true }
    } else if (path === '/api/v1/integrations/oidc/identities') {
      body = identityLinks
    } else if (path === '/api/v1/integrations/oidc/test-discovery' && request.method() === 'POST') {
      const { issuer } = request.postDataJSON()
      body = {
        ok: true, issuer, checkedAt: new Date().toISOString(),
        authorizationEndpoint: issuer + '/authorize', tokenEndpoint: issuer + '/token', jwksUri: issuer + '/keys',
      }
    } else if (path === '/api/v1/integrations/oidc' && request.method() === 'PUT') {
      const payload = request.postDataJSON()
      updates.push(payload)
      body = { ...payload, licensed: true, clientSecret: undefined, hasClientSecret: true, updatedAt: new Date().toISOString() }
    } else if (path === '/api/v1/integrations/oidc') {
      body = { licensed: true, enabled: false, name: 'Entra ID', issuer: 'https://login.example.test/tenant/v2.0', clientId: 'nodeaccess-client', hasClientSecret: true, scopes: ['openid', 'profile', 'email'], allowedDomains: ['example.test'], autoProvision: false, requireMfaClaim: false, acceptedAmrValues: ['mfa'], acceptedAcrValues: [], updatedAt: new Date().toISOString() }
    } else if (path === '/api/v1/integrations/google') {
      body = { enabled: false, clientId: null, adminEmail: null, domain: null, syncIntervalMinutes: 60, autoProvision: false, hasServiceAccount: false, updatedAt: null }
    } else if (path === '/api/v1/integrations/ldap') {
      body = {
        ...inactiveIntegration, url: null, bindDn: null, hasBindPassword: false, baseDn: null,
        userSearchFilter: null, startTls: false, tlsRejectUnauthorized: true, autoProvision: false,
      }
    } else if (path === '/api/v1/integrations/openai') {
      body = { ...inactiveIntegration, hasApiKey: false, baseUrl: null, defaultModel: null, auditInstructions: null }
    } else if (path === '/api/v1/integrations') body = []
    else if (path.includes('/preferences')) body = null
    else body = []
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })

  const page = await context.newPage()
  await require('../coverage/playwright-coverage.cjs').attachBrowserCoverage(page, browser)
  page.on('pageerror', (error) => anomalies.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') anomalies.push(message.text()) })
  await page.goto(`${FRONTEND}/admin/integrations`, { waitUntil: 'networkidle' })
  const panels = page.locator('[data-integration-panel]')
  await page.getByTestId('oidc-integration-card').waitFor()
  const names = await panels.evaluateAll(items => items.map(item => item.dataset.integrationPanel))
  for (const required of ['scim', 'network-access', 'oidc', 'ldap', 'google', 'openai']) {
    if (!names.includes(required)) throw new Error(`Painel de integração ausente: ${required}`)
  }
  for (const name of names) {
    const toggle = page.locator(`[data-integration-toggle="${name}"]`)
    const initial = await toggle.getAttribute('aria-expanded')
    if (!['true', 'false'].includes(initial)) throw new Error(`Estado inicial ausente: ${name}`)
    await toggle.press('Enter')
    if (await toggle.getAttribute('aria-expanded') === initial) throw new Error(`Enter não alternou ${name}`)
    if (name === 'scim') {
      const details = page.locator('[data-integration-panel="scim"] details').first()
      if (!(await details.evaluate(element => element.open))) await details.locator('summary').first().click()
      await details.getByText(`${FRONTEND}/api/v1/scim/v2`, { exact: true }).waitFor()
    }
    await toggle.press('Space')
    if (await toggle.getAttribute('aria-expanded') !== initial) throw new Error(`Espaço não restaurou ${name}`)
  }
  const card = page.getByTestId('oidc-integration-card')
  await card.waitFor()
  if (await card.getAttribute('data-integration-open') !== 'false') throw new Error('Cartão OIDC deveria iniciar recolhido')
  await card.locator('[data-integration-toggle="oidc"]').click()
  await card.locator('summary').first().focus()
  await page.keyboard.press('Enter')
  await card.getByTestId('oidc-issuer').locator('input').waitFor()

  const callback = await card.locator('input[readonly]').inputValue()
  if (callback !== `${FRONTEND}/auth/oidc/callback`) throw new Error(`Callback incorreta: ${callback}`)
  // Segredo já salvo: o campo não é exibido (sem exposição nem placeholder com o valor).
  if (await card.getByTestId('oidc-client-secret').count() !== 0) throw new Error('Segredo existente não deveria exibir campo editável')

  await card.getByTestId('oidc-issuer').locator('input').fill('https://login.microsoftonline.com/common/v2.0')
  await card.getByText(/Tenant ID.*GUID|GUID Tenant ID/i).waitFor()
  await card.getByRole('button', { name: /^Salvar$|^Save$/ }).click()
  await page.locator('.n-message').getByText(/Tenant ID.*GUID|GUID Tenant ID/i).waitFor()
  if (updates.length !== 0) throw new Error('Issuer Entra multitenant inválido foi enviado à API')

  await card.getByTestId('oidc-issuer').locator('input').fill('https://login.microsoftonline.com/72f988bf-86f1-41af-91ab-2d7cd011db47/v2.0')
  await card.getByTestId('oidc-entra-guidance').waitFor()
  const autoProvisionCheckbox = card.getByRole('checkbox', { name: /Auto-provisionar|Auto-provision/ })
  const autoProvisionDisabled = await autoProvisionCheckbox.evaluate((element) => (
    element.hasAttribute('disabled')
      || element.getAttribute('aria-disabled') === 'true'
      || element.closest('.n-checkbox')?.classList.contains('n-checkbox--disabled') === true
  ))
  if (!autoProvisionDisabled) throw new Error('JIT por e-mail permaneceu disponível para Microsoft Entra ID')

  await card.getByTestId('oidc-name').locator('input').fill('SSO Entra corporativo')
  await card.getByTestId('oidc-domains').locator('input').fill('EXAMPLE.TEST, subsidiary.test, EXAMPLE.TEST')
  await card.getByRole('checkbox', { name: /Exigir evidência de MFA|Require MFA evidence/ }).check()
  await card.getByTestId('oidc-accepted-amr').locator('input').fill('MFA, otp, MFA')
  await card.getByTestId('oidc-accepted-acr').locator('input').fill('urn:example:mfa')
  await card.getByTestId('oidc-test-discovery').click()
  await card.getByTestId('oidc-discovery-success').waitFor()
  await card.locator('.n-switch').click()
  await card.getByRole('button', { name: /^Salvar$|^Save$/ }).click()
  await page.locator('.n-message').getByText(/Configuração OIDC salva|OIDC configuration saved/i).waitFor()
  if (updates.length !== 1 || 'clientSecret' in updates[0]) throw new Error('Atualização expôs ou duplicou client secret')
  if (!updates[0].enabled || updates[0].name !== 'SSO Entra corporativo') throw new Error('Estado OIDC incorreto no payload')
  if (updates[0].autoProvision !== false) throw new Error('Auto-provisionamento inseguro foi enviado para Microsoft Entra ID')
  if (updates[0].allowedDomains.join(',') !== 'EXAMPLE.TEST,subsidiary.test') throw new Error('Lista de domínios não foi normalizada')
  if (!updates[0].requireMfaClaim || updates[0].acceptedAmrValues.join(',') !== 'MFA,otp' || updates[0].acceptedAcrValues[0] !== 'urn:example:mfa') throw new Error('Garantia MFA OIDC não foi persistida corretamente')

  await card.getByTestId('oidc-issuer').locator('input').fill('https://dev-12345678.okta.com/oauth2/default')
  await card.getByTestId('oidc-scopes').locator('input').fill('openid, profile, email')
  await card.getByTestId('oidc-okta-guidance').waitFor()
  await card.getByText('Okta', { exact: true }).waitFor()
  await card.getByText('OKTA', { exact: true }).waitFor()
  await card.getByText(/scope groups|groups scope/i).waitFor()
  await card.getByTestId('oidc-scopes').locator('input').fill('openid, profile, email, groups')
  await card.getByText(/scope groups|groups scope/i).waitFor({ state: 'hidden' })

  // Tenant policy is now managed directly under Settings, outside the provider card.
  if (await page.getByTestId('tenant-auth-policy-card').count()) throw new Error('Política de autenticação ainda foi montada em Integrações')
  const policyPage = await context.newPage()
  await policyPage.goto(`${FRONTEND}/admin/settings?section=authentication`, { waitUntil: 'networkidle' })
  const policyCard = policyPage.getByTestId('tenant-auth-policy-card')
  await policyCard.waitFor()
  await policyCard.locator('summary').focus()
  await policyPage.keyboard.press('Enter')
  const requiredSso = policyCard.getByRole('switch', { name: /Exigir SSO|Require SSO/ })
  const localLogin = policyCard.getByRole('switch', { name: /Permitir login local|Allow local sign-in/ })
  const localLoginGuarded = await localLogin.evaluate((element) => (
    element.getAttribute('aria-disabled') === 'true' || element.classList.contains('n-switch--disabled')
  ))
  const ssoGuarded = await requiredSso.evaluate((element) => (
    element.getAttribute('aria-disabled') === 'true' || element.classList.contains('n-switch--disabled')
  ))
  if (!ssoGuarded || !localLoginGuarded || await requiredSso.getAttribute('aria-checked') !== 'false') {
    throw new Error('SSO obrigatório foi habilitado sem break-glass')
  }
  await policyCard.locator('input[autocomplete="username"]').fill('rescue@example.test')
  await policyCard.locator('input[autocomplete="current-password"]').fill('temporary-validation-secret')
  await policyCard.getByRole('button', { name: /Validar conta|Validate account/ }).click()
  await policyPage.locator('.n-message').getByText(/Conta break-glass validada|Break-glass account validated/i).waitFor()
  if (breakGlassValidations.length !== 1 || breakGlassValidations[0].password !== 'temporary-validation-secret') {
    throw new Error('Credenciais break-glass não foram enviadas ao endpoint dedicado')
  }
  if (await policyCard.locator('input[autocomplete="current-password"]').inputValue()) {
    throw new Error('Senha break-glass permaneceu no formulário após validação')
  }
  const localLoginStillGuarded = await localLogin.evaluate((element) => (
    element.getAttribute('aria-disabled') === 'true' || element.classList.contains('n-switch--disabled')
  ))
  if (localLoginStillGuarded) throw new Error('Controle de login local permaneceu bloqueado após break-glass')
  await requiredSso.click()
  await policyCard.getByRole('switch', { name: /Provisionamento JIT|JIT provisioning/ }).click()
  await policyCard.locator('.n-input-number input').first().fill('50')
  await policyCard.getByRole('button', { name: /^Salvar$|^Save$/ }).click()
  await policyPage.getByTestId('auth-policy-sso-impact').waitFor()
  await policyPage.getByTestId('auth-policy-jit-impact').waitFor()
  const confirmImpact = policyPage.getByTestId('auth-policy-confirm-impact')
  if (policyUpdates.length || await confirmImpact.isEnabled()) throw new Error('Alteração liberada sem ciência do impacto')
  await policyPage.getByTestId('auth-policy-impact-acknowledgement').click()
  await confirmImpact.click()
  await policyPage.locator('.n-message').getByText(/Política de autenticação salva|Authentication policy saved/i).waitFor()
  if (policyUpdates.length !== 1 || policyUpdates[0].ssoRequired !== true || policyUpdates[0].jitProvisioningEnabled !== true || 'password' in policyUpdates[0]) {
    throw new Error('Política administrativa enviou estado inseguro ou incorreto')
  }
  await policyPage.close()

  const identities = card.locator('details').filter({ hasText: 'user@example.test' }).last()
  await identities.locator(':scope > summary').click()
  await card.getByText('user@example.test', { exact: true }).first().waitFor()
  await card.getByRole('button', { name: /Revogar vínculo de user@example.test|Revoke identity link for user@example.test/ }).click()
  const revokeDialog = page.getByRole('dialog')
  await revokeDialog.getByRole('button', { name: /Revogar vínculo|Revoke link/ }).click()
  await page.locator('.n-message').getByText(/Vínculo OIDC revogado|OIDC identity link revoked/i).waitFor()
  if (revokedIdentities.length !== 1 || revokedIdentities[0] !== 31) throw new Error('Revogação OIDC não foi enviada ao vínculo correto')
  await card.locator('.n-tag__content').filter({ hasText: /^(Revogado|Revoked)$/ }).waitFor()

  await page.setViewportSize({ width: 360, height: 740 })
  const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: innerWidth }))
  if (width.scroll > width.inner) throw new Error('Configuração OIDC possui overflow horizontal no mobile')
  if (anomalies.length) throw new Error(`Anomalias do navegador: ${anomalies.join('; ')}`)
  console.log(JSON.stringify({ changeId: 'NA-0019', result: 'passed', callbackUrl: true, secretPreserved: true, keyboardExpanded: true, entraIssuerGuarded: true, entraProvisioningGuarded: true, oktaGuidance: true, oktaGroupsScopeGuidance: true, updateValidated: true, mandatorySsoGuarded: true, localLoginGuarded: true, breakGlassValidated: true, breakGlassPasswordCleared: true, policyUpdateValidated: true, identityRevocationValidated: true, mobileNoOverflow: true, browserAnomalies: anomalies }, null, 2))
  await browser.close()
}

main().catch((error) => { console.error(error); process.exit(1) })
