import type { PrismaClient, Integration, User } from '@prisma/client'
import type { Redis } from 'ioredis'
import bcrypt from 'bcrypt'
import { createHmac } from 'node:crypto'
import { env } from '../../config/env.js'
import { encrypt, decrypt } from '../../shared/crypto.js'
import { AppError, BadRequestError, ConflictError, UnauthorizedError } from '../../shared/errors.js'
import { assertNotTrial } from '../trials/trial-policy.js'
import { RadiusConfiguration, type RadiusConfigurationSource, type RadiusServerConfig } from './radius-config.js'
import type { RadiusAuthenticator } from './radius-client.js'
import { TenantAuthPolicyRepository } from './tenant-auth-policy.repository.js'
import type { LogRepository } from '../logs/log.repository.js'
import { TotpService } from './totp.service.js'
import type { RadiusHistoryService, RadiusHistoryEntry } from './radius-history.service.js'
import { radiusUdpLabAllowed } from './radius-transport-policy.js'

export interface RadiusUpdate {
  enabled: boolean; address: string; port: number; timeoutMs: number; secret?: string
  transport?: 'udp' | 'tls'
  secondary?: RadiusServerConfig['secondary'] | null
  tls?: { serverName: string; caCert?: string; clientCert?: string; clientKey?: string } | null
}
interface Stored {
  version?: 2; recoveryRequired?: boolean; address?: string; port?: number; timeoutMs?: number
  transport?: 'udp' | 'tls'; secondary?: RadiusServerConfig['secondary']; serverName?: string
  encrypted?: string; iv?: string
}
interface PublicConfig {
  enabled: boolean; source: string; readOnly: boolean; address: string | null; port: number; timeoutMs: number
  hasSecret: boolean; recoveryReady: boolean; localLoginEnabled: boolean; ssoRequired: boolean; updatedAt: Date | null
  transport: 'udp' | 'tls'; secondary: RadiusServerConfig['secondary'] | null
  tls: { serverName: string; hasCaCert: boolean; hasClientCert: boolean; hasClientKey: boolean } | null
  configurationState: 'valid' | 'missing' | 'corrupt' | 'recovery'; canRecover: boolean
  labUdpAllowed: boolean
}
function stored(value: string): Stored {
  try { const parsed: unknown = JSON.parse(value); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed } catch { /* generic error below */ }
  throw new BadRequestError('Configuração RADIUS indisponível')
}
function recoveryValid(user: User | null | undefined, tenantId: number, validatedAt: Date | null | undefined): user is User {
  return !!validatedAt && !!user && user.tenantId === tenantId && user.active && !user.deletedAt && user.role === 'ADMIN'
    && !!user.passwordHash && !user.forcePasswordChange && (!user.lockedUntil || user.lockedUntil <= new Date())
}
function conflict(error: unknown): never {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'P2034') throw new ConflictError('Configuração alterada simultaneamente; recarregue e tente novamente')
  throw error
}
export class RadiusAdminService implements RadiusConfigurationSource {
  constructor(private readonly db: PrismaClient, private readonly file: RadiusConfiguration,
    private readonly client: RadiusAuthenticator, private readonly logs: LogRepository,
    private readonly support?: { history: RadiusHistoryService; redis: Pick<Redis, 'set'> }) {}

  private row(tenantId: number): Promise<Integration | null> { return this.db.integration.findUnique({ where: { tenantId_provider: { tenantId, provider: 'radius' } } }) }
  async has(tenantId: number): Promise<boolean> { return this.file.has(tenantId) || !!(await this.row(tenantId))?.enabled }
  async get(tenantId: number): Promise<Readonly<RadiusServerConfig> | undefined> {
    if (this.file.has(tenantId)) return this.file.get(tenantId)
    const row = await this.row(tenantId)
    if (row?.enabled && stored(row.config).recoveryRequired) throw new BadRequestError('Configuração RADIUS em recuperação')
    return row?.enabled ? this.decode(tenantId, row.config) : undefined
  }
  private decode(tenantId: number, value: string): Readonly<RadiusServerConfig> {
    try {
      const c = stored(value)
      if (!c.encrypted || !c.iv) throw new Error('Missing encrypted material')
      const clear = decrypt({ encrypted: c.encrypted, iv: c.iv })
      const material = c.version === 2 ? JSON.parse(clear) as { secret?: string; caCert?: string; clientCert?: string; clientKey?: string } : { secret: clear }
      return RadiusConfiguration.fromEntries([{ tenantId, address: c.address, port: c.port, timeoutMs: c.timeoutMs,
        secret: material.secret, ...(c.transport ? { transport: c.transport } : {}), ...(c.secondary ? { secondary: c.secondary } : {}),
        ...(c.transport === 'tls' ? { tls: { serverName: c.serverName, caCert: material.caCert, clientCert: material.clientCert, clientKey: material.clientKey } } : {}),
      }]).get(tenantId)!
    } catch { throw new BadRequestError('Configuração RADIUS indisponível') }
  }
  async getPublic(tenantId: number, adminId?: number): Promise<PublicConfig> {
    const row = await this.row(tenantId)
    const file = this.file.get(tenantId)
    let config = file
    let state: PublicConfig['configurationState'] = file ? 'valid' : row ? 'corrupt' : 'missing'
    if (!file && row) {
      try {
        const recovering = stored(row.config).recoveryRequired === true
        if (recovering) state = 'recovery'
        config = this.decode(tenantId, row.config)
        state = recovering ? 'recovery' : 'valid'
      } catch { /* corrupt/tombstone remains explicit; runtime stays fail-closed */ }
    }
    const policy = new TenantAuthPolicyRepository(this.db)
    const requested = await policy.find(tenantId)
    const recovery = await policy.getBreakGlass(tenantId)
    return { enabled: state === 'recovery' ? false : !!file || !!row?.enabled, source: file ? 'file' : row ? 'database' : 'none', readOnly: !!file,
      address: config?.address ?? null, port: config?.port ?? (radiusUdpLabAllowed() ? 1812 : 2083), timeoutMs: config?.timeoutMs ?? 3000,
      hasSecret: !!config && config.transport !== 'tls', recoveryReady: !!recovery,
      configurationState: state, canRecover: !file && state === 'corrupt' && !!recovery && recovery.userId === adminId,
      transport: config ? config.transport ?? 'udp' : radiusUdpLabAllowed() ? 'udp' : 'tls', secondary: config?.secondary ?? null,
      labUdpAllowed: radiusUdpLabAllowed(),
      tls: config?.tls ? { serverName: config.tls.serverName, hasCaCert: true, hasClientCert: true, hasClientKey: true } : null,
      localLoginEnabled: (requested?.localLoginEnabled ?? true) && !requested?.ssoRequired, ssoRequired: requested?.ssoRequired ?? false,
      updatedAt: file ? null : row?.updatedAt ?? null }
  }
  async update(tenantId: number, adminId: number, dto: RadiusUpdate): Promise<PublicConfig> {
    await assertNotTrial(tenantId)
    if (this.file.has(tenantId)) throw new ConflictError('Configuração gerenciada por arquivo; somente leitura')
    await this.db.$transaction(async tx => {
      const existing = await tx.integration.findUnique({ where: { tenantId_provider: { tenantId, provider: 'radius' } } })
      const recovering = !!existing && stored(existing.config).recoveryRequired === true
      let old: Readonly<RadiusServerConfig> | undefined
      if (existing) {
        try { old = this.decode(tenantId, existing.config) } catch (error) { if (!recovering) throw error }
      }
      let config
      const transport = dto.transport ?? old?.transport ?? (radiusUdpLabAllowed() ? 'udp' : 'tls')
      const secondary = dto.secondary === undefined ? old?.secondary : dto.secondary ?? undefined
      const tls = transport === 'tls' ? { serverName: dto.tls?.serverName ?? old?.tls?.serverName,
        caCert: dto.tls?.caCert ?? old?.tls?.caCert, clientCert: dto.tls?.clientCert ?? old?.tls?.clientCert,
        clientKey: dto.tls?.clientKey ?? old?.tls?.clientKey } : undefined
      try { config = RadiusConfiguration.fromEntries([{ tenantId, address: dto.address, port: dto.port, timeoutMs: dto.timeoutMs,
        secret: dto.secret ?? (old?.transport === 'tls' ? undefined : old?.secret),
        ...(transport === 'tls' || dto.transport || old?.transport ? { transport } : {}),
        ...(tls ? { tls } : {}), ...(secondary ? { secondary } : {}),
      }]).get(tenantId)! }
      catch { throw new BadRequestError('Configuração RADIUS inválida') }
      if (config.transport !== 'tls' && !radiusUdpLabAllowed(config)) throw new BadRequestError('RadSec/TLS obrigatório; UDP disponível apenas no laboratório autorizado')
      const policy = await tx.tenantAuthPolicy.findUnique({ where: { tenantId }, include: { breakGlassUser: true } })
      const user = policy?.breakGlassUser
      const recovery = recoveryValid(user, tenantId, policy?.breakGlassValidatedAt)
      if (dto.enabled && !recovery) throw new BadRequestError('Habilitar RADIUS exige conta de recuperação validada')
      if (dto.enabled && policy?.ssoRequired) throw new BadRequestError('SSO obrigatório impede ativar login RADIUS')
      const changed = existing?.enabled !== dto.enabled || JSON.stringify(old) !== JSON.stringify(config)
      const hold = recovering && !dto.enabled
      const persisted: Stored = { version: 2, address: config.address, port: config.port, timeoutMs: config.timeoutMs,
        ...(config.transport ? { transport: config.transport } : {}), ...(config.secondary ? { secondary: config.secondary } : {}),
        ...(config.tls ? { serverName: config.tls.serverName } : {}), ...(hold ? { recoveryRequired: true } : {}),
        ...encrypt(JSON.stringify({ secret: config.secret, ...(config.tls ? { caCert: config.tls.caCert, clientCert: config.tls.clientCert, clientKey: config.tls.clientKey } : {}) })),
      }
      const encoded = JSON.stringify(persisted)
      if (Buffer.byteLength(encoded, 'utf8') > 65535) throw new BadRequestError('Configuração RADIUS excede o limite de armazenamento')
      await tx.integration.upsert({ where: { tenantId_provider: { tenantId, provider: 'radius' } }, create: { tenantId, provider: 'radius', enabled: dto.enabled || hold, config: encoded }, update: { enabled: dto.enabled || hold, config: encoded } })
      if (dto.enabled) await tx.tenantAuthPolicy.update({ where: { tenantId }, data: { localLoginEnabled: false } })
      if (changed && (dto.enabled || existing?.enabled)) await tx.user.updateMany({ where: { tenantId, ...(recovery ? { id: { not: user.id } } : {}) }, data: { sessionVersion: { increment: 1 } } })
    }, { isolationLevel: 'Serializable' }).catch(conflict)
    await this.logs.logAdminEvent({ adminId, action: 'UPDATE_RADIUS_CONFIG', targetType: 'Integration', targetId: tenantId, details: JSON.stringify({ enabled: dto.enabled, secretReplaced: dto.secret !== undefined }) }).catch(() => {})
    return this.getPublic(tenantId, adminId)
  }
  async history(tenantId: number): Promise<{ entries: RadiusHistoryEntry[] }> {
    if (!this.support) throw new AppError('Histórico indisponível', 503)
    return this.support.history.list(tenantId)
  }
  async recover(tenantId: number, adminId: number, password: string, token: string): Promise<PublicConfig> {
    await assertNotTrial(tenantId)
    if (this.file.has(tenantId)) throw new ConflictError('Configuração gerenciada por arquivo; somente leitura')
    if (!this.support) throw new AppError('Recuperação indisponível', 503)
    const policy = await this.db.tenantAuthPolicy.findUnique({ where: { tenantId }, include: { breakGlassUser: true } })
    const user = policy?.breakGlassUser
    if (!recoveryValid(user, tenantId, policy?.breakGlassValidatedAt) || user.id !== adminId || !user.mfaEnabled || !user.mfaSecret
      || !await bcrypt.compare(password, user.passwordHash!) || !new TotpService().verify(user.mfaSecret, token)) throw new UnauthorizedError('Não foi possível validar a recuperação')
    const digest = createHmac('sha256', env.JWT_SECRET).update(token).digest('hex')
    if (await this.support.redis.set(`radius:recovery:${tenantId}:${adminId}:${digest}`, 'used', 'EX', 120, 'NX') !== 'OK') throw new UnauthorizedError('Não foi possível validar a recuperação')
    await this.db.$transaction(async tx => {
      const currentPolicy = await tx.tenantAuthPolicy.findUnique({ where: { tenantId }, include: { breakGlassUser: true } })
      const current = currentPolicy?.breakGlassUser
      if (!recoveryValid(current, tenantId, currentPolicy?.breakGlassValidatedAt) || current.id !== adminId
        || current.sessionVersion !== user.sessionVersion || current.passwordHash !== user.passwordHash || current.mfaSecret !== user.mfaSecret || !current.mfaEnabled) throw new UnauthorizedError()
      const row = await tx.integration.findUnique({ where: { tenantId_provider: { tenantId, provider: 'radius' } } })
      if (!row) throw new ConflictError('Nenhuma configuração para recuperar')
      let valid = true
      try { this.decode(tenantId, row.config) } catch { valid = false }
      if (valid) throw new ConflictError('Configuração válida; use a edição administrativa')
      await tx.integration.upsert({ where: { tenantId_provider: { tenantId, provider: 'radius' } },
        create: { tenantId, provider: 'radius', enabled: true, config: '{"recoveryRequired":true}' },
        update: { enabled: true, config: '{"recoveryRequired":true}' } })
      await tx.tenantAuthPolicy.update({ where: { tenantId }, data: { localLoginEnabled: false } })
      await tx.user.updateMany({ where: { tenantId, id: { not: adminId } }, data: { sessionVersion: { increment: 1 } } })
    }, { isolationLevel: 'Serializable' }).catch(conflict)
    await this.logs.logAdminEvent({ adminId, action: 'RECOVER_RADIUS_CONFIG', targetType: 'Integration', targetId: tenantId, details: JSON.stringify({ recoveryRequired: true }) }).catch(() => {})
    return this.getPublic(tenantId, adminId)
  }
  async test(tenantId: number, username: string, password: string): Promise<{ status: 'accepted' | 'rejected' | 'unavailable'; checkedAt: string }> {
    await assertNotTrial(tenantId)
    const row = await this.row(tenantId)
    const config = this.file.get(tenantId) ?? (row ? this.decode(tenantId, row.config) : undefined)
    if (!config) throw new BadRequestError('Salve a configuração antes de testar')
    if (config.transport !== 'tls' && !radiusUdpLabAllowed(config)) throw new BadRequestError('RadSec/TLS obrigatório; UDP disponível apenas no laboratório autorizado')
    let status: 'accepted' | 'rejected' | 'unavailable' = 'unavailable'
    try { const result = await this.client.authenticate(config, username, password); status = result === 'accept' ? 'accepted' : result === 'reject' ? 'rejected' : 'unavailable' } catch { /* no protocol diagnostics or credentials */ }
    return { status, checkedAt: new Date().toISOString() }
  }
}
