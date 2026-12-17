import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { randomBytes, randomUUID, createHmac } from 'node:crypto'
import { isIPv4 } from 'node:net'

// Only the disposable runner invokes this worker. Never print API bodies or credentials.
const require = createRequire(new URL('../../apps/backend/package.json', import.meta.url))
const { PrismaClient } = require('@prisma/client')
const Redis = require('ioredis')
const bcrypt = require('bcrypt')
const speakeasy = require('speakeasy')
const jwt = require('jsonwebtoken')
let stage = 'configuration', db, redis
const checks = []
function ensure(condition) { if (!condition) throw new Error('CHECK_FAILED') }
// Endpoints come only from the runner's private config after Docker ownership/network inspection.
// This address guard is additional containment, not proof that an arbitrary private server is disposable.
function laboratoryEndpoint(value, protocol) {
  const url = new URL(value)
  const host = url.hostname, octets = host.split('.').map(Number)
  const privateAddress = isIPv4(host) && (octets[0] === 127 || octets[0] === 10
    || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    || (octets[0] === 192 && octets[1] === 168))
  ensure(url.protocol === protocol && privateAddress)
  return url
}
async function main() {
  const file = process.env.RADIUS_FULLSTACK_CASES_FILE
  ensure(file)
  const c = JSON.parse(await readFile(file, 'utf8')), mode = process.argv[2]
  ensure(['seed', 'test', 'outage'].includes(mode))
  ensure(laboratoryEndpoint(c.databaseUrl, 'mysql:').pathname.startsWith('/nodeaccess_radius_'))
  laboratoryEndpoint(c.redisUrl, 'redis:')
  ensure(/^radius-lab-[a-z0-9-]+$/.test(c.tenantSlug))
  ensure(c.username.endsWith('@example.test') && c.jwtSecret.length >= 32)
  db = new PrismaClient({ datasources: { db: { url: c.databaseUrl } }, log: [] })
  redis = new Redis(c.redisUrl, { password: c.redisPassword, lazyConnect: true, maxRetriesPerRequest: 1,
    connectTimeout: 5000, retryStrategy: () => null })
  redis.on('error', () => {})
  await redis.connect()
  if (mode === 'seed') {
    stage = 'seed'
    ensure(!await db.tenant.findUnique({ where: { slug: c.tenantSlug } }))
    c.recoveryEmail ||= `recovery-${c.tenantSlug}@example.test`
    c.recoveryPassword ||= randomBytes(24).toString('hex')
    c.totpSecret ||= speakeasy.generateSecret({ length: 20 }).base32
    c.recoveryTotpSecret ||= speakeasy.generateSecret({ length: 20 }).base32
    const tenant = await db.tenant.create({ data: { slug: c.tenantSlug, name: 'Disposable RADIUS laboratory' } })
    c.tenantId = tenant.id
    const user = await db.user.create({ data: { tenantId: tenant.id, email: c.username, name: 'Synthetic RADIUS account',
      // Different local password lets the outage case detect unintended fallback.
      passwordHash: await bcrypt.hash(c.recoveryPassword, 10), mfaEnabled: true, mfaSecret: c.totpSecret, forcePasswordChange: false } })
    const recovery = await db.user.create({ data: { tenantId: tenant.id, email: c.recoveryEmail, name: 'Synthetic recovery account',
      role: 'ADMIN', passwordHash: await bcrypt.hash(c.recoveryPassword, 10), mfaEnabled: true,
      mfaSecret: c.recoveryTotpSecret, forcePasswordChange: false } })
    c.userId = user.id; c.recoveryId = recovery.id
    await db.tenantAuthPolicy.create({ data: { tenantId: tenant.id, localLoginEnabled: false, mfaRequired: true,
      lockoutMaxAttempts: 3, lockoutDurationMinutes: 5, breakGlassUserId: recovery.id, breakGlassValidatedAt: new Date() } })
    await writeFile(file, JSON.stringify(c), { mode: 0o600 })
    checks.push('fresh-prisma-tenant-users-recovery-policy')
    return
  }
  laboratoryEndpoint(c.baseUrl, 'http:')
  ensure((await db.user.findUnique({ where: { id: c.userId } }))?.tenantId === c.tenantId)
  const post = async (route, body) => {
    const response = await fetch(`${c.baseUrl}/api/v1/auth/${route}`, { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) })
    return { status: response.status, body: await response.json() }
  }
  const login = (password = c.password, email = c.username, tenantSlug = c.tenantSlug) => post('login', { email, password, tenantSlug })
  const verify = (tempToken, secret = c.totpSecret) => post('verify-totp', {
    setupToken: tempToken, token: speakeasy.totp({ secret, encoding: 'base32' }) })
  const payload = token => jwt.verify(token, c.jwtSecret)
  const rejected = response => ensure(response.status === 401 && !response.body.accessToken && !response.body.refreshToken && !response.body.tempToken)
  const snapshots = async () => ({ refresh: (await redis.keys('refresh:*')).sort(), sessions: (await redis.keys('login-session:*')).sort() })
  const unchanged = async before => ensure(JSON.stringify(await snapshots()) === JSON.stringify(before))
  const userState = () => db.user.findUnique({ where: { id: c.userId } })
  async function session(response, method, userId) {
    ensure(response.status === 200)
    const refresh = payload(response.body.refreshToken), access = payload(response.body.accessToken)
    ensure(refresh.stage === 'refresh' && refresh.authMethod === method && refresh.sub === String(userId))
    ensure(access.stage === 'authenticated' && access.tenantId === c.tenantId && access.sub === String(userId))
    ensure(await redis.get(`refresh:${refresh.jti}`) === String(c.tenantId))
    ensure(await redis.ttl(`refresh:${refresh.jti}`) > 0)
    const metadata = JSON.parse(await redis.get(`login-session:${refresh.jti}`) || 'null')
    ensure(metadata?.authMethod === method && metadata?.userId === userId && metadata?.tenantId === c.tenantId)
    ensure(await redis.ttl(`login-session:${refresh.jti}`) > 0)
    return refresh
  }
  if (mode === 'outage') {
    stage = 'radius-outage'
    // Isolate this failure check from the preceding traffic. Never flush the disposable Redis globally.
    const reference = createHmac('sha256', c.jwtSecret).update(`nodeaccess:auth-rate:${c.tenantSlug}:${c.username.toLowerCase()}`).digest('hex').slice(0, 32)
    await redis.del(`auth:rate:login:identity:${reference}`)
    const before = await snapshots(), attempts = (await userState()).failedLoginAttempts
    rejected(await login(c.recoveryPassword))
    ensure((await userState()).failedLoginAttempts === attempts)
    await unchanged(before)
    checks.push('radius-unavailable-no-local-fallback-no-counter-no-session')
    stage = 'break-glass'
    const recovery = await login(c.recoveryPassword, c.recoveryEmail)
    ensure(recovery.status === 200 && payload(recovery.body.tempToken).authMethod === 'break_glass')
    await unchanged(before)
    await session(await verify(recovery.body.tempToken, c.recoveryTotpSecret), 'break_glass', c.recoveryId)
    checks.push('local-break-glass-requires-mfa-during-radius-outage')
    return
  }
  stage = 'radius-accept'
  const before = await snapshots(), accepted = await login()
  ensure(accepted.status === 200)
  ensure(!accepted.body.accessToken && !accepted.body.refreshToken && accepted.body.requiresMfaSetup === false)
  const temporary = payload(accepted.body.tempToken)
  ensure(temporary.authMethod === 'radius' && temporary.stage === 'mfa_pending' && temporary.tenantId === c.tenantId)
  await unchanged(before)
  checks.push('radius-accept-only-mfa-no-persisted-session')
  stage = 'invalid-mfa'
  let invalid = 0
  while (speakeasy.totp.verify({ secret: c.totpSecret, encoding: 'base32', token: String(invalid).padStart(6, '0'), window: 1 })) invalid++
  const denied = await post('verify-totp', { setupToken: accepted.body.tempToken, token: String(invalid).padStart(6, '0') })
  ensure(denied.status === 403)
  await unchanged(before)
  checks.push('invalid-totp-no-persisted-session')
  stage = 'valid-mfa'
  const authenticated = await verify(accepted.body.tempToken), refresh = await session(authenticated, 'radius', c.userId)
  checks.push('valid-totp-radius-jwt-redis-session-positive-ttls')
  stage = 'refresh'
  const renewed = await post('refresh', { refreshToken: authenticated.body.refreshToken })
  ensure(renewed.status === 200 && payload(renewed.body.accessToken).sid === refresh.jti && !renewed.body.refreshToken)
  ensure((await post('refresh', { refreshToken: authenticated.body.refreshToken })).status === 200)
  checks.push('existing-refresh-contract-renews-access-without-rotation')
  stage = 'session-version-revocation'
  const pending = await login()
  ensure(pending.status === 200)
  await db.user.update({ where: { id: c.userId }, data: { sessionVersion: { increment: 1 } } })
  rejected(await verify(pending.body.tempToken))
  rejected(await post('refresh', { refreshToken: authenticated.body.refreshToken }))
  ensure(await redis.exists(`refresh:${refresh.jti}`) === 0)
  checks.push('mysql-session-version-revokes-pending-mfa-and-refresh')
  stage = 'radius-reject'
  rejected(await login(randomBytes(24).toString('hex')))
  ensure((await userState()).failedLoginAttempts === 1)
  checks.push('radius-reject-increments-mysql-counter')
  const count = await db.user.count({ where: { tenantId: c.tenantId } }), withoutSession = await snapshots()
  for (const [name, change, restore] of [
    ['inactive-user', { active: false }, { active: true }],
    ['deleted-user', { deletedAt: new Date() }, { deletedAt: null }],
    ['locked-user', { lockedUntil: new Date(Date.now() + 60000) }, { lockedUntil: null }],
  ]) {
    stage = name
    await db.user.update({ where: { id: c.userId }, data: change })
    try { rejected(await login()) } finally { await db.user.update({ where: { id: c.userId }, data: restore }) }
    ensure((await userState()).failedLoginAttempts === 1)
    await unchanged(withoutSession)
    checks.push(`${name}-rejected-without-session-or-counter`)
  }
  stage = 'tenant-scope'
  rejected(await login(c.password, c.username, `${c.tenantSlug}-missing`))
  await db.tenant.update({ where: { id: c.tenantId }, data: { active: false } })
  try { rejected(await login()) } finally { await db.tenant.update({ where: { id: c.tenantId }, data: { active: true } }) }
  checks.push('missing-and-inactive-tenant-rejected')
  stage = 'trial-ineligible'
  const trialId = randomUUID()
  await db.trialRegistration.create({ data: { id: trialId, tenantId: c.tenantId, name: 'Synthetic trial',
    status: 'ACTIVE', expiresAt: new Date(Date.now() + 3600000), profileJson: {}, privacyVersion: 'laboratory' } })
  try { rejected(await login()) } finally { await db.trialRegistration.delete({ where: { id: trialId } }) }
  ensure(await db.user.count({ where: { tenantId: c.tenantId } }) === count)
  await unchanged(withoutSession)
  checks.push('active-trial-rejects-radius-without-provisioning')
  stage = 'lockout-threshold'
  rejected(await login(randomBytes(24).toString('hex')))
  rejected(await login(randomBytes(24).toString('hex')))
  const locked = await userState()
  // lockAccount deliberately resets the consecutive-attempt counter when persisting the lock.
  ensure(locked.failedLoginAttempts === 0 && locked.lockedUntil?.getTime() > Date.now())
  rejected(await login())
  ensure((await userState()).failedLoginAttempts === 0)
  await db.user.update({ where: { id: c.userId }, data: { failedLoginAttempts: 0, lockedUntil: null } })
  checks.push('configured-lockout-threshold-persisted-in-mysql')
  stage = 'http-rate-limit'
  const rateIdentity = `rate-${c.tenantSlug}@example.test`
  for (let attempt = 0; attempt < 12; attempt++) rejected(await login(c.password, rateIdentity))
  ensure((await login(c.password, rateIdentity)).status === 429)
  const reference = createHmac('sha256', c.jwtSecret).update(`nodeaccess:auth-rate:${c.tenantSlug}:${rateIdentity}`).digest('hex').slice(0, 32)
  const rateKey = `auth:rate:login:identity:${reference}`
  ensure(Number(await redis.get(rateKey)) === 13 && await redis.ttl(rateKey) > 0)
  ensure(await db.user.count({ where: { tenantId: c.tenantId } }) === count)
  checks.push('real-http-429-with-redis-counter-and-ttl')
}
try {
  await main()
  process.stdout.write(`${JSON.stringify({ passed: true, checks })}\n`)
} catch {
  // Prisma, JWT and fetch exceptions may contain secrets. Report only the fixed stage.
  process.stdout.write(`${JSON.stringify({ passed: false, failure: stage, checks })}\n`)
  process.exitCode = 1
} finally {
  await db?.$disconnect().catch(() => {})
  redis?.disconnect()
}
