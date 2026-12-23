/**
 * NA-0226 — connected devices.
 * - Login: recognises the browser (opaque cookie), records it and raises a new-device alert (auth log, portal
 *   banner, e-mail) unless it is the user's first device or the tenant turned the alert off. Never blocks login.
 * - Profile: the user's devices and live login sessions; disconnect one, the others, rename or forget a device.
 * - Admin report (own tenant) and platform summary (numbers only).
 * Disconnecting sessions also closes the terminals and graphical sessions they opened.
 */
import type { AuthMethod } from '../../shared/guards.js'
import { logger } from '../../config/logger.js'
import { BadRequestError, ConflictError, NotFoundError } from '../../shared/errors.js'
import type { LoginSessionRecord, LoginSessionRegistry, LoginSessionView } from '../auth/login-session.registry.js'
import type { EmailTransportConfig, SendEmailOptions } from '../email/email.service.js'
import { deviceHash, newDeviceToken, type LoginDeviceContext } from './device-cookie.js'
import { summarizeUserAgent } from './user-agent-summary.js'
import {
  MAX_RETENTION_DAYS, MIN_RETENTION_DAYS, type DevicePolicy, type DeviceReportRow, type DeviceReportSummary,
  type PlatformDeviceTenantRow, type UserDeviceRepository, type UserDeviceRow,
} from './user-device.repository.js'

const DAY_MS = 24 * 60 * 60 * 1000
const ALERT_WINDOW_MS = 7 * DAY_MS
const LABEL_MAX = 60

export interface DeviceView {
  id: number; label: string | null; browser: string | null; os: string | null
  firstSeenAt: string; lastSeenAt: string; firstIp: string | null; lastIp: string | null
  lastAuthMethod: string | null; loginCount: number; current: boolean
}
export interface MyDevices {
  currentDeviceId: number | null
  devices: Array<DeviceView & { sessions: LoginSessionView[] }>
  /** Live sessions without a recognised device (opened before NA-0226 or when recognition failed). */
  otherSessions: LoginSessionView[]
}
export interface DeviceReport {
  summary: DeviceReportSummary
  rows: Array<Omit<DeviceReportRow, 'firstSeenAt' | 'lastSeenAt'> & { firstSeenAt: string; lastSeenAt: string; isNew: boolean; activeSessions: number; extensions: number }>
  total: number
}
export interface ReportQuery { periodDays?: number; search?: string; authMethod?: string; onlyNew?: boolean; page?: number; limit?: number }
export interface RecognizeInput {
  tenantId: number; userId: number; email: string; authMethod: AuthMethod
  ip?: string | undefined; userAgent?: string | undefined; device: LoginDeviceContext
}

interface Users {
  logAdminEvent(data: { adminId: number; action: string; targetType: string; targetId: number; details?: string }): Promise<void>
  logAuthEvent(data: { userId?: number; eventType: 'NEW_DEVICE_LOGIN'; ip?: string; userAgent?: string; success: boolean }): Promise<void>
  findByIdInTenant(id: number, tenantId: number): Promise<{ deletedAt?: Date | null } | null>
}
interface TerminalCloser { closeLoginSessions(authTenantId: number, userId: number, refs: string[]): Promise<number> }
interface Mailer {
  getTransportConfig(tenantId: number): Promise<EmailTransportConfig | null>
  send(config: EmailTransportConfig, options: SendEmailOptions): Promise<void>
}

const iso = (value: Date): string => value.toISOString()
const clampInt = (value: unknown, fallback: number, min: number, max: number): number => {
  const n = Number(value)
  return Number.isSafeInteger(n) ? Math.min(max, Math.max(min, n)) : fallback
}
export function deviceName(device: Pick<UserDeviceRow, 'label' | 'browser' | 'os'>): string {
  return device.label || [device.browser, device.os].filter(Boolean).join(' · ') || 'Navegador desconhecido'
}

const SEEN_INTERVAL_MS = 60 * 60 * 1000

export class UserDeviceService {
  private retentionTimer: NodeJS.Timeout | null = null

  constructor(
    private readonly repo: UserDeviceRepository,
    private readonly registry: LoginSessionRegistry,
    private readonly users: Users,
    private readonly closer?: TerminalCloser,
    private readonly mailer?: Mailer,
    private readonly now: () => number = Date.now,
  ) {}

  // --- login ---------------------------------------------------------------------------------------------

  /** Returns the device id, or null when recognition failed (the caller still completes the login). */
  async recognize(input: RecognizeInput): Promise<number | null> {
    const { browser, os } = summarizeUserAgent(input.userAgent)
    // A presented cookie this user does not know yet is replaced by a fresh value, so a copied or chosen
    // cookie can never be adopted as a known device (and silence the new-device notice) later.
    const replacement = input.device.fresh ? null : newDeviceToken()
    const touched = await this.repo.touch({
      tenantId: input.tenantId, userId: input.userId, deviceHash: deviceHash(input.device.token),
      ...(replacement && { newDeviceHash: deviceHash(replacement) }),
      browser, os, ip: input.ip?.slice(0, 64) ?? null, authMethod: input.authMethod,
    }, new Date(this.now()))
    if (touched.isNew && replacement) input.device.token = replacement
    input.device.recognized = true
    if (touched.isNew && !touched.firstForUser) {
      void this.alert(input, touched.id, { browser, os }).catch(error => logger.warn({ err: error, tenantId: input.tenantId }, 'Falha no aviso de dispositivo novo'))
    }
    return touched.id
  }

  /**
   * NA-0226 — keeps the device's last use current while its session is refreshed (not only at login), so
   * retention counts real use. At most one write per hour per device; never blocks the refresh.
   */
  async seen(input: { tenantId: number; userId: number; jti: string; ip?: string | undefined }): Promise<void> {
    const deviceId = await this.registry.deviceOf(input.jti)
    if (!deviceId) return
    await this.repo.markSeen(input.tenantId, input.userId, deviceId, input.ip?.slice(0, 64) ?? null, new Date(this.now()), SEEN_INTERVAL_MS)
  }

  private async alert(input: RecognizeInput, deviceId: number, family: { browser: string | null; os: string | null }): Promise<void> {
    const policy = await this.repo.policy(input.tenantId)
    if (!policy.newDeviceAlertEnabled) return
    await this.repo.markAlerted(deviceId)
    await this.users.logAuthEvent({
      userId: input.userId, eventType: 'NEW_DEVICE_LOGIN', success: true,
      ...(input.ip && { ip: input.ip }), ...(input.userAgent && { userAgent: input.userAgent }),
    })
    const transport = await this.mailer?.getTransportConfig(input.tenantId)
    if (!transport || !this.mailer) return
    const when = new Date(this.now()).toISOString().replace('T', ' ').slice(0, 16)
    await this.mailer.send(transport, {
      to: input.email,
      subject: 'Novo acesso à sua conta — NodeAccess',
      // No link on purpose: a look-alike e-mail must not be able to train users to click.
      text: [
        'Houve um login na sua conta NodeAccess a partir de um dispositivo novo.',
        '',
        `Navegador: ${deviceName({ label: null, ...family })}`,
        `IP: ${input.ip ?? 'desconhecido'}`,
        `Quando (UTC): ${when}`,
        '',
        'Se foi você, nada a fazer.',
        'Se não foi você: entre no portal NodeAccess pelo endereço de sempre, abra Perfil > Dispositivos conectados,',
        'desconecte o dispositivo e troque sua senha. Avise o administrador.',
      ].join('\n'),
    })
  }

  // --- profile -------------------------------------------------------------------------------------------

  async mine(tenantId: number, userId: number, sid?: string): Promise<MyDevices> {
    const [devices, sessions] = await Promise.all([this.repo.listForUser(tenantId, userId), this.registry.list(tenantId, userId, sid)])
    const currentDeviceId = sessions.find(session => session.current)?.deviceId ?? null
    const known = new Set(devices.map(device => device.id))
    return {
      currentDeviceId,
      devices: devices.map(device => ({
        ...this.view(device, currentDeviceId),
        sessions: sessions.filter(session => session.deviceId === device.id),
      })),
      otherSessions: sessions.filter(session => session.deviceId === null || !known.has(session.deviceId)),
    }
  }

  async revokeOwnSession(tenantId: number, userId: number, ref: string, sid?: string): Promise<void> {
    const result = await this.registry.revoke(tenantId, userId, ref, sid)
    if (result.state === 'missing') throw new NotFoundError('Sessão')
    if (result.state === 'current') throw new ConflictError('Esta é a sua sessão atual; use Sair')
    await this.afterRevoke(tenantId, userId, userId, 'LOGIN_SESSION_REVOKED_SELF', [{ ref, record: result.record }])
  }

  async revokeOtherSessions(tenantId: number, userId: number, sid?: string): Promise<{ revoked: number }> {
    if (!sid) throw new ConflictError('Sessão atual não identificada; use Sair de todos')
    const revoked = await this.registry.revokeWhere(tenantId, userId, () => true, sid)
    await this.afterRevoke(tenantId, userId, userId, 'LOGIN_SESSIONS_REVOKED_OTHERS', revoked)
    return { revoked: revoked.length }
  }

  async rename(tenantId: number, userId: number, deviceId: number, label: string | null): Promise<void> {
    const clean = label?.trim().slice(0, LABEL_MAX) || null
    if (!await this.repo.rename(tenantId, userId, deviceId, clean)) throw new NotFoundError('Dispositivo')
  }

  async acknowledge(tenantId: number, userId: number, deviceId: number): Promise<void> {
    if (!await this.repo.findForUser(tenantId, userId, deviceId)) throw new NotFoundError('Dispositivo')
    await this.repo.acknowledge(tenantId, userId, deviceId, new Date(this.now()))
  }

  async forgetOwn(tenantId: number, userId: number, deviceId: number, sid?: string): Promise<{ revoked: number }> {
    const device = await this.repo.findForUser(tenantId, userId, deviceId)
    if (!device) throw new NotFoundError('Dispositivo')
    if (deviceId === await this.registry.deviceOf(sid)) throw new ConflictError('Este é o dispositivo atual; use Sair')
    return this.forget(tenantId, userId, userId, device, sid, 'USER_DEVICE_FORGOTTEN_SELF')
  }

  /** Recent new-device alerts not yet answered, except the device the user is on. */
  async pendingAlerts(tenantId: number, userId: number, sid?: string): Promise<DeviceView[]> {
    const current = await this.registry.deviceOf(sid)
    const alerts = await this.repo.pendingAlerts(tenantId, userId, new Date(this.now() - ALERT_WINDOW_MS))
    return alerts.filter(device => device.id !== current).map(device => this.view(device, current))
  }

  // --- admin ---------------------------------------------------------------------------------------------

  async report(tenantId: number, query: ReportQuery): Promise<DeviceReport> {
    const periodDays = clampInt(query.periodDays, 30, 1, 365)
    const since = new Date(this.now() - periodDays * DAY_MS)
    const filter = {
      since, onlyNew: query.onlyNew === true, page: clampInt(query.page, 1, 1, 10_000), limit: clampInt(query.limit, 30, 1, 500),
      ...(query.search?.trim() && { search: query.search.trim().slice(0, 120) }),
      ...(query.authMethod?.trim() && { authMethod: query.authMethod.trim().slice(0, 20) }),
    }
    const [summary, page, live] = await Promise.all([
      this.repo.reportSummary(tenantId, since), this.repo.report(tenantId, filter), this.registry.liveByDevice(tenantId),
    ])
    const extensions = await this.repo.extensionCounts(tenantId, [...new Set(page.rows.map(row => row.userId))])
    return {
      summary,
      total: page.total,
      rows: page.rows.map(row => ({
        ...row, firstSeenAt: iso(new Date(row.firstSeenAt)), lastSeenAt: iso(new Date(row.lastSeenAt)),
        isNew: new Date(row.firstSeenAt).getTime() >= since.getTime(),
        activeSessions: live.get(row.deviceId) ?? 0, extensions: extensions.get(row.userId) ?? 0,
      })),
    }
  }

  /** Admin: disconnects every live session of a device (never the admin's own current session). */
  async adminDisconnect(tenantId: number, adminId: number, deviceId: number, sid?: string): Promise<{ revoked: number }> {
    const device = await this.tenantDevice(tenantId, deviceId)
    const revoked = await this.registry.revokeWhere(tenantId, device.userId, record => record.deviceId === deviceId, sid)
    await this.afterRevoke(tenantId, device.userId, adminId, 'USER_DEVICE_DISCONNECTED', revoked, deviceId)
    return { revoked: revoked.length }
  }

  async adminForget(tenantId: number, adminId: number, deviceId: number, sid?: string): Promise<{ revoked: number }> {
    const device = await this.tenantDevice(tenantId, deviceId)
    if (device.userId === adminId && deviceId === await this.registry.deviceOf(sid)) throw new ConflictError('Este é o seu dispositivo atual; use Sair')
    return this.forget(tenantId, device.userId, adminId, device, sid, 'USER_DEVICE_FORGOTTEN')
  }

  getPolicy(tenantId: number): Promise<DevicePolicy> {
    return this.repo.policy(tenantId)
  }

  async savePolicy(tenantId: number, adminId: number, input: { retentionDays: unknown; newDeviceAlertEnabled: unknown }): Promise<DevicePolicy> {
    const retentionDays = Number(input.retentionDays)
    if (!Number.isSafeInteger(retentionDays) || retentionDays < MIN_RETENTION_DAYS || retentionDays > MAX_RETENTION_DAYS) {
      throw new BadRequestError(`Retenção deve ficar entre ${MIN_RETENTION_DAYS} e ${MAX_RETENTION_DAYS} dias`)
    }
    if (typeof input.newDeviceAlertEnabled !== 'boolean') throw new BadRequestError('Aviso de dispositivo novo inválido')
    const saved = await this.repo.savePolicy(tenantId, { retentionDays, newDeviceAlertEnabled: input.newDeviceAlertEnabled })
    await this.users.logAdminEvent({ adminId, action: 'DEVICE_POLICY_UPDATED', targetType: 'Tenant', targetId: tenantId,
      details: JSON.stringify(saved) }).catch(() => { /* best-effort */ })
    return saved
  }

  // --- platform ------------------------------------------------------------------------------------------

  async platformSummary(periodDays?: number): Promise<{ periodDays: number; tenants: PlatformDeviceTenantRow[]; newPerDay: Array<{ day: string; total: number }> }> {
    const days = clampInt(periodDays, 30, 1, 365)
    return { periodDays: days, ...await this.repo.platformSummary(new Date(this.now() - days * DAY_MS)) }
  }

  // --- retention -----------------------------------------------------------------------------------------

  async purgeExpired(): Promise<number> {
    const removed = await this.repo.purgeExpired()
    if (removed) logger.info({ removed }, 'Dispositivos vencidos removidos pela retenção')
    return removed
  }

  /** Daily retention job (first run a few minutes after start, so boot stays light). */
  startRetention(intervalMs = DAY_MS, firstDelayMs = 5 * 60_000): void {
    if (this.retentionTimer) return
    const run = (): void => { void this.purgeExpired().catch(error => logger.warn({ err: error }, 'Falha na retenção de dispositivos')) }
    const first = setTimeout(() => { run(); this.retentionTimer = setInterval(run, intervalMs); this.retentionTimer.unref() }, firstDelayMs)
    first.unref()
    this.retentionTimer = first
  }

  stopRetention(): void {
    if (this.retentionTimer) clearTimeout(this.retentionTimer)
    this.retentionTimer = null
  }

  // --- helpers -------------------------------------------------------------------------------------------

  private view(device: UserDeviceRow, currentDeviceId: number | null): DeviceView {
    return {
      id: device.id, label: device.label, browser: device.browser, os: device.os,
      firstSeenAt: iso(device.firstSeenAt), lastSeenAt: iso(device.lastSeenAt), firstIp: device.firstIp, lastIp: device.lastIp,
      lastAuthMethod: device.lastAuthMethod, loginCount: device.loginCount, current: device.id === currentDeviceId,
    }
  }

  private async tenantDevice(tenantId: number, deviceId: number): Promise<UserDeviceRow> {
    const device = await this.repo.findInTenant(tenantId, deviceId)
    const user = device ? await this.users.findByIdInTenant(device.userId, tenantId) : null
    if (!device || !user || user.deletedAt) throw new NotFoundError('Dispositivo')
    return device
  }

  private async forget(tenantId: number, userId: number, actorId: number, device: UserDeviceRow, sid: string | undefined, action: string): Promise<{ revoked: number }> {
    const revoked = await this.registry.revokeWhere(tenantId, userId, record => record.deviceId === device.id, sid)
    await this.repo.remove(tenantId, userId, device.id)
    await this.afterRevoke(tenantId, userId, actorId, action, revoked, device.id)
    return { revoked: revoked.length }
  }

  private async afterRevoke(tenantId: number, userId: number, actorId: number, action: string, revoked: Array<{ ref: string; record: LoginSessionRecord }>, deviceId?: number): Promise<void> {
    const closed = revoked.length
      ? await this.closer?.closeLoginSessions(tenantId, userId, revoked.map(entry => entry.ref)).catch(error => {
        logger.warn({ err: error, tenantId, userId }, 'Falha ao encerrar terminais da sessão de login')
        return 0
      }) ?? 0
      : 0
    await this.users.logAdminEvent({
      adminId: actorId, action, targetType: 'User', targetId: userId,
      details: JSON.stringify({
        ...(deviceId !== undefined && { deviceId }),
        sessions: revoked.map(entry => ({ ip: entry.record.ip, lastIp: entry.record.lastIp, authMethod: entry.record.authMethod })),
        terminalsClosed: closed,
      }),
    }).catch(() => { /* best-effort */ })
  }
}
