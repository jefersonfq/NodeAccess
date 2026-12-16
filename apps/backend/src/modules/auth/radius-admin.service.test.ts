import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { PrismaClient } from '@prisma/client'
import type { LogRepository } from '../logs/log.repository.js'
import { RadiusConfiguration, type RadiusServerConfig } from './radius-config.js'
import { RadiusAdminService } from './radius-admin.service.js'
import { configureTrialPolicy } from '../trials/trial-policy.js'
import bcrypt from 'bcrypt'
import * as speakeasy from 'speakeasy'
import type { RadiusHistoryService } from './radius-history.service.js'
import * as crypto from '../../shared/crypto.js'

vi.mock('../../shared/crypto.js', () => ({ encrypt: (s: string) => ({ encrypted: Buffer.from(s).toString('base64'), iv: 'test-iv' }), decrypt: (s: { encrypted: string }) => Buffer.from(s.encrypted, 'base64').toString() }))
const secret = 'synthetic-radius-secret-32-bytes!!'
const dto = { enabled: true, address: '127.0.0.1', port: 1812, timeoutMs: 500, secret }
let tlsDirectory: string, tlsMaterial: NonNullable<RadiusServerConfig['tls']>
beforeAll(async () => {
  await mkdir(resolve('.tmp'), { recursive: true, mode: 0o700 })
  tlsDirectory = await mkdtemp(resolve('.tmp/radius-admin-policy-'))
  const modulePath = resolve('tools/radius/tls-fixture.mjs')
  const fixture = await import(modulePath) as { createTlsFixture: (directory: string, subnet: string) => Promise<NonNullable<RadiusServerConfig['tls']>> }
  tlsMaterial = await fixture.createTlsFixture(tlsDirectory, '127.0.0.1/32')
}, 20000)
afterAll(async () => { if (tlsDirectory) await rm(tlsDirectory, { recursive: true, force: true }) })
beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'test'); vi.stubEnv('AUTH_RADIUS_UDP_LAB', 'true')
  vi.stubEnv('AUTH_RADIUS_UDP_LAB_ENDPOINTS', JSON.stringify([{ address: dto.address, port: dto.port }]))
})
afterEach(() => vi.unstubAllEnvs())
function setup(file = RadiusConfiguration.fromEntries([])) {
  let row: { enabled: boolean; config: string; updatedAt: Date } | null = null
  const recovery = { id: 10, tenantId: 1, active: true, role: 'ADMIN', passwordHash: bcrypt.hashSync('recovery-lab-password', 4), forcePasswordChange: false, deletedAt: null, lockedUntil: null,
    mfaEnabled: true, mfaSecret: 'JBSWY3DPEHPK3PXP', sessionVersion: 0 }
  const integration = { findUnique: vi.fn(() => Promise.resolve(row)), upsert: vi.fn((input: { create: typeof row }) => { row = input.create; return Promise.resolve(row) }) }
  const policy = { findUnique: vi.fn(() => Promise.resolve({ breakGlassValidatedAt: new Date(), breakGlassUser: recovery, localLoginEnabled: false, ssoRequired: false })), update: vi.fn() }
  const users = { updateMany: vi.fn() }
  const tx = { integration, tenantAuthPolicy: policy, user: users }
  const db = { ...tx, $transaction: vi.fn((fn: (value: typeof tx) => unknown) => Promise.resolve(fn(tx))) }
  const logs = { logAdminEvent: vi.fn(async () => {}) }
  const client = { authenticate: vi.fn(() => Promise.resolve('accept' as const)) }
  const replay = { set: vi.fn().mockResolvedValue('OK') }
  const history = { list: vi.fn().mockResolvedValue({ entries: [] }) }
  const service = new RadiusAdminService(db as unknown as PrismaClient, file, client, logs as unknown as LogRepository, { redis: replay, history: history as unknown as RadiusHistoryService })
  return { service, integration, policy, users, client, logs, recovery, db, replay, history,
    setRow: (value: typeof row) => { row = value } }
}
describe('RADIUS administration', () => {
  it('migrates inherited UDP to operational TLS with private material and no UDP permission', async () => {
    const s = setup(); await s.service.update(1, 10, dto)
    vi.stubEnv('NODE_ENV', 'production')
    const migrated = await s.service.update(1, 10, { ...dto, port: 2083, transport: 'tls', tls: tlsMaterial })
    expect(migrated).toMatchObject({ enabled: true, transport: 'tls', port: 2083, labUdpAllowed: false, hasSecret: false })
    expect(JSON.stringify(migrated)).not.toContain('BEGIN')
    expect(await s.service.test(1, 'synthetic-user', 'password')).toMatchObject({ status: 'accepted' })
    expect(s.client.authenticate).toHaveBeenCalledWith(expect.objectContaining({ transport: 'tls', secret: 'radsec' }), 'synthetic-user', 'password')
  })
  it('keeps inherited UDP enabled and fail-closed while rejecting operational save and diagnostic', async () => {
    const s = setup()
    await s.service.update(1, 10, dto)
    vi.stubEnv('NODE_ENV', 'production')
    s.integration.upsert.mockClear(); s.client.authenticate.mockClear()
    expect(await s.service.getPublic(1, 10)).toMatchObject({ enabled: true, transport: 'udp', labUdpAllowed: false, configurationState: 'valid' })
    expect(await s.service.has(1)).toBe(true)
    expect(await s.service.get(1)).toMatchObject({ address: dto.address })
    await expect(s.service.update(1, 10, { ...dto, transport: 'udp' })).rejects.toThrow('RadSec/TLS obrigatório')
    await expect(s.service.test(1, 'synthetic-user', 'password')).rejects.toThrow('RadSec/TLS obrigatório')
    expect(s.integration.upsert).not.toHaveBeenCalled(); expect(s.client.authenticate).not.toHaveBeenCalled()
  })
  it('defaults empty operational configuration to TLS without granting UDP through a secondary', async () => {
    const s = setup()
    await expect(s.service.update(1, 10, { ...dto, secondary: { address: '127.0.0.2', port: 1812 } })).rejects.toThrow('RadSec/TLS obrigatório')
    expect(s.integration.upsert).not.toHaveBeenCalled()
    vi.stubEnv('NODE_ENV', 'production')
    expect(await s.service.getPublic(1, 10)).toMatchObject({ enabled: false, transport: 'tls', port: 2083, labUdpAllowed: false })
  })
  it('rejects encrypted configuration exceeding the database TEXT limit before mutation', async () => {
    const s = setup()
    const encrypt = vi.spyOn(crypto, 'encrypt').mockReturnValueOnce({ encrypted: 'x'.repeat(65536), iv: 'test' })
    try {
      await expect(s.service.update(1, 10, dto)).rejects.toMatchObject({ statusCode: 400 })
      expect(s.integration.upsert).not.toHaveBeenCalled(); expect(s.users.updateMany).not.toHaveBeenCalled()
    } finally { encrypt.mockRestore() }
  })
  it('reports corrupt state only and scopes recovery to validated recovery actor', async () => {
    const s = setup(); s.setRow({ enabled: true, config: '{bad private data', updatedAt: new Date() })
    expect(await s.service.getPublic(1, 10)).toMatchObject({ configurationState: 'corrupt', canRecover: true, address: null, hasSecret: false })
    expect(await s.service.getPublic(1, 99)).toMatchObject({ configurationState: 'corrupt', canRecover: false })
    expect(JSON.stringify(await s.service.getPublic(1, 10))).not.toContain('private data')
  })
  it('recovers with password/TOTP into a blocked tombstone, tests replacement and only activation releases it', async () => {
    const s = setup(); s.setRow({ enabled: true, config: '{}', updatedAt: new Date() })
    const token = speakeasy.totp({ secret: s.recovery.mfaSecret, encoding: 'base32' })
    expect(await s.service.recover(1, 10, 'recovery-lab-password', token)).toMatchObject({ configurationState: 'recovery', enabled: false })
    expect(await s.service.has(1)).toBe(true)
    await expect(s.service.get(1)).rejects.toThrow('recuperação')
    expect(JSON.stringify(s.replay.set.mock.calls)).not.toContain(token)
    expect(JSON.stringify(s.logs.logAdminEvent.mock.calls)).not.toContain('recovery-lab-password')
    await s.service.update(1, 10, { ...dto, enabled: false })
    expect(await s.service.has(1)).toBe(true)
    expect(await s.service.getPublic(1, 10)).toMatchObject({ configurationState: 'recovery', enabled: false, hasSecret: true })
    await expect(s.service.get(1)).rejects.toThrow('recuperação')
    expect(await s.service.test(1, 'synthetic', 'ephemeral')).toMatchObject({ status: 'accepted' })
    await s.service.update(1, 10, dto)
    expect(await s.service.getPublic(1, 10)).toMatchObject({ configurationState: 'valid', enabled: true })
    expect((await s.service.get(1))?.secret).toBe(secret)
  })
  it('refuses other administrator and invalid recovery credentials before writing', async () => {
    const s = setup(); s.setRow({ enabled: true, config: '{}', updatedAt: new Date() })
    const token = speakeasy.totp({ secret: s.recovery.mfaSecret, encoding: 'base32' })
    await expect(s.service.recover(1, 99, 'recovery-lab-password', token)).rejects.toMatchObject({ statusCode: 401 })
    await expect(s.service.recover(1, 10, 'wrong-password', token)).rejects.toMatchObject({ statusCode: 401 })
    await expect(s.service.recover(1, 10, 'recovery-lab-password', 'bad')).rejects.toMatchObject({ statusCode: 401 })
    expect(s.replay.set).not.toHaveBeenCalled(); expect(s.integration.upsert).not.toHaveBeenCalled()
  })
  it('refuses reused TOTP and recovery identity changed during reauthentication', async () => {
    const s = setup(); s.setRow({ enabled: true, config: '{}', updatedAt: new Date() })
    const token = speakeasy.totp({ secret: s.recovery.mfaSecret, encoding: 'base32' })
    s.replay.set.mockResolvedValueOnce(null)
    await expect(s.service.recover(1, 10, 'recovery-lab-password', token)).rejects.toMatchObject({ statusCode: 401 })
    const policy = await s.policy.findUnique()
    s.policy.findUnique.mockResolvedValueOnce(policy).mockResolvedValueOnce({ ...policy, breakGlassUser: { ...s.recovery, sessionVersion: 1 } })
    await expect(s.service.recover(1, 10, 'recovery-lab-password', token)).rejects.toMatchObject({ statusCode: 401 })
    expect(s.integration.upsert).not.toHaveBeenCalled()
  })
  it('does not reset valid configuration and only returns scoped history', async () => {
    const s = setup(); await s.service.update(1, 10, dto); s.integration.upsert.mockClear()
    const token = speakeasy.totp({ secret: s.recovery.mfaSecret, encoding: 'base32' })
    await expect(s.service.recover(1, 10, 'recovery-lab-password', token)).rejects.toMatchObject({ statusCode: 409 })
    expect(s.integration.upsert).not.toHaveBeenCalled()
    expect(await s.service.history(1)).toEqual({ entries: [] }); expect(s.history.list).toHaveBeenCalledWith(1)
  })
  it('rejects SSO-required activation', async () => {
    const s = setup(); const policy = await s.policy.findUnique()
    s.policy.findUnique.mockResolvedValue({ ...policy, ssoRequired: true })
    await expect(s.service.update(1, 10, dto)).rejects.toThrow('SSO')
    expect(s.integration.upsert).not.toHaveBeenCalled()
  })
  it('keeps corrupt enabled configuration fail-closed', async () => {
    const s = setup(); s.integration.findUnique.mockResolvedValue({ enabled: true, config: '{}', updatedAt: new Date() })
    expect(await s.service.has(1)).toBe(true)
    await expect(s.service.get(1)).rejects.toThrow('indisponível')
    expect(s.integration.findUnique).toHaveBeenCalledWith({ where: { tenantId_provider: { tenantId: 1, provider: 'radius' } } })
  })
  it('propagates database failure instead of choosing local login', async () => {
    const s = setup(); s.integration.findUnique.mockRejectedValue(new Error('database unavailable'))
    await expect(s.service.has(1)).rejects.toThrow('database unavailable')
  })
  it('maps serialization conflicts to a safe conflict', async () => {
    const s = setup(); s.db.$transaction.mockRejectedValueOnce({ code: 'P2034', message: 'private sql' })
    await expect(s.service.update(1, 10, dto)).rejects.toMatchObject({ statusCode: 409 })
  })
  it('does not restore local login when disabling and revokes prior sessions', async () => {
    const s = setup(); await s.service.update(1, 10, dto); s.policy.update.mockClear(); s.users.updateMany.mockClear()
    await s.service.update(1, 10, { ...dto, enabled: false })
    expect(s.policy.update).not.toHaveBeenCalled(); expect(s.users.updateMany).toHaveBeenCalledTimes(1)
  })
  it('refuses trial mutation and diagnostic before remote requests', async () => {
    const s = setup(); configureTrialPolicy(() => Promise.resolve({ status: 'ACTIVE', expiresAt: new Date(Date.now() + 60000), profileJson: {} }))
    try {
      await expect(s.service.update(1, 10, dto)).rejects.toThrow()
      await expect(s.service.test(1, 'test', 'test')).rejects.toThrow()
      expect(s.integration.upsert).not.toHaveBeenCalled(); expect(s.client.authenticate).not.toHaveBeenCalled()
    } finally { configureTrialPolicy(() => Promise.resolve(null)) }
  })
  it('encrypts secret, redacts public data and atomically revokes other users', async () => {
    const s = setup()
    const result = await s.service.update(1, 10, dto)
    expect(JSON.stringify(result)).not.toContain(secret)
    expect(s.integration.upsert.mock.calls[0]![0].create?.config).not.toContain(secret)
    expect(s.users.updateMany).toHaveBeenCalledWith({ where: { tenantId: 1, id: { not: 10 } }, data: { sessionVersion: { increment: 1 } } })
    expect(s.policy.update).toHaveBeenCalledWith({ where: { tenantId: 1 }, data: { localLoginEnabled: false } })
    expect((await s.service.get(1))?.secret).toBe(secret)
    expect(JSON.stringify(s.logs.logAdminEvent.mock.calls)).not.toContain(secret)
  })
  it('preserves omitted secret and does not revoke unchanged configuration', async () => {
    const s = setup(); await s.service.update(1, 10, dto); s.users.updateMany.mockClear()
    await s.service.update(1, 10, { enabled: true, address: dto.address, port: 1812, timeoutMs: 500 })
    expect((await s.service.get(1))?.secret).toBe(secret)
    expect(s.users.updateMany).not.toHaveBeenCalled()
  })
  it('refuses activation without valid recovery before writing', async () => {
    const s = setup(); s.recovery.active = false
    await expect(s.service.update(1, 10, dto)).rejects.toThrow('recuperação')
    expect(s.integration.upsert).not.toHaveBeenCalled()
  })
  it('protects file-managed tenants', async () => {
    const s = setup(RadiusConfiguration.fromEntries([{ tenantId: 1, address: dto.address, port: 1812, secret }]))
    await expect(s.service.update(1, 10, dto)).rejects.toThrow('somente leitura')
    expect(s.integration.upsert).not.toHaveBeenCalled()
  })
  it('tests saved disabled config without enabling login or writing credentials', async () => {
    const s = setup(); await s.service.update(1, 10, { ...dto, enabled: false }); s.integration.upsert.mockClear()
    expect(await s.service.has(1)).toBe(false)
    expect(await s.service.test(1, 'synthetic', 'ephemeral')).toMatchObject({ status: 'accepted' })
    expect(s.integration.upsert).not.toHaveBeenCalled()
    expect(await s.service.get(1)).toBeUndefined()
    s.client.authenticate.mockRejectedValueOnce(new Error('private protocol data'))
    expect(await s.service.test(1, 'synthetic', 'ephemeral')).toMatchObject({ status: 'unavailable' })
  })
  it('rejects public destinations and missing initial secret', async () => {
    const s = setup()
    await expect(s.service.update(1, 10, { ...dto, address: '8.8.8.8' })).rejects.toThrow('inválida')
    await expect(s.service.update(1, 10, { ...dto, secret: undefined })).rejects.toThrow('inválida')
    expect(s.integration.upsert).not.toHaveBeenCalled()
  })
})
