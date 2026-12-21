/** NA-0226 — persistence of recognised devices and the per-tenant device policy. */
import { Prisma, type PrismaClient } from '@prisma/client'

export const DEFAULT_RETENTION_DAYS = 90
export const MIN_RETENTION_DAYS = 7
export const MAX_RETENTION_DAYS = 730
/** "Many devices" threshold of the reports (active devices per user). */
export const MANY_DEVICES_THRESHOLD = 3

export interface UserDeviceRow {
  id: number; tenantId: number; userId: number
  browser: string | null; os: string | null; label: string | null
  firstIp: string | null; lastIp: string | null; lastAuthMethod: string | null
  loginCount: number; firstSeenAt: Date; lastSeenAt: Date
  acknowledgedAt: Date | null; alerted: boolean
}
export interface DevicePolicy { retentionDays: number; newDeviceAlertEnabled: boolean }
export interface TouchInput {
  tenantId: number; userId: number; deviceHash: string
  /** Hash stored when the device is new (a cookie this user never had is replaced, never adopted). */
  newDeviceHash?: string
  browser: string | null; os: string | null; ip: string | null; authMethod: string
}
export interface DeviceReportFilter { since: Date; search?: string; authMethod?: string; onlyNew: boolean; page: number; limit: number }
export interface DeviceReportRow {
  deviceId: number; userId: number; userName: string; userEmail: string
  browser: string | null; os: string | null; label: string | null
  firstSeenAt: Date; lastSeenAt: Date; lastIp: string | null; lastAuthMethod: string | null; loginCount: number
}
export interface DeviceReportSummary { usersWithDevices: number; activeDevices: number; newDevices: number; usersWithManyDevices: number }
export interface PlatformDeviceTenantRow {
  tenantId: number; tenantName: string
  usersWithDevices: number; activeDevices: number; newDevices: number; usersWithManyDevices: number
}

const SELECT = {
  id: true, tenantId: true, userId: true, browser: true, os: true, label: true, firstIp: true, lastIp: true,
  lastAuthMethod: true, loginCount: true, firstSeenAt: true, lastSeenAt: true, acknowledgedAt: true, alerted: true,
} as const

const num = (value: unknown): number => Number(value ?? 0)
const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'

export class UserDeviceRepository {
  constructor(private readonly db: PrismaClient) {}

  /** Records a login on a device; `isNew` when the browser is unknown for this user, `firstForUser` when it is the user's first. */
  async touch(input: TouchInput, now = new Date()): Promise<{ id: number; isNew: boolean; firstForUser: boolean }> {
    const where = { userId_deviceHash: { userId: input.userId, deviceHash: input.deviceHash } }
    const update = async (): Promise<{ id: number; isNew: boolean; firstForUser: boolean }> => {
      const row = await this.db.userDevice.update({ where, select: { id: true }, data: {
        lastSeenAt: now, lastIp: input.ip, lastAuthMethod: input.authMethod, loginCount: { increment: 1 },
        ...(input.browser && { browser: input.browser }), ...(input.os && { os: input.os }),
      } })
      return { id: row.id, isNew: false, firstForUser: false }
    }
    const existing = await this.db.userDevice.findUnique({ where, select: { id: true, tenantId: true } })
    if (existing && existing.tenantId === input.tenantId) return update()
    if (existing) {
      // Same user id in another tenant cannot happen (users are tenant-scoped); never mix rows if it ever does.
      throw new Error('device tenant mismatch')
    }
    const others = await this.db.userDevice.count({ where: { tenantId: input.tenantId, userId: input.userId } })
    try {
      const row = await this.db.userDevice.create({ select: { id: true }, data: {
        tenantId: input.tenantId, userId: input.userId, deviceHash: input.newDeviceHash ?? input.deviceHash, browser: input.browser, os: input.os,
        firstIp: input.ip, lastIp: input.ip, lastAuthMethod: input.authMethod, firstSeenAt: now, lastSeenAt: now,
      } })
      return { id: row.id, isNew: true, firstForUser: others === 0 }
    } catch (error) {
      if (isUniqueViolation(error)) return update() // two concurrent first logins on the same browser
      throw error
    }
  }

  async markAlerted(id: number): Promise<void> {
    await this.db.userDevice.update({ where: { id }, data: { alerted: true } })
  }

  listForUser(tenantId: number, userId: number): Promise<UserDeviceRow[]> {
    return this.db.userDevice.findMany({ where: { tenantId, userId }, select: SELECT, orderBy: { lastSeenAt: 'desc' } })
  }

  findForUser(tenantId: number, userId: number, id: number): Promise<UserDeviceRow | null> {
    return this.db.userDevice.findFirst({ where: { id, tenantId, userId }, select: SELECT })
  }

  findInTenant(tenantId: number, id: number): Promise<UserDeviceRow | null> {
    return this.db.userDevice.findFirst({ where: { id, tenantId }, select: SELECT })
  }

  /** NA-0226 — last use from a session refresh: one conditional write at most per `minIntervalMs`. */
  async markSeen(tenantId: number, userId: number, id: number, ip: string | null, now: Date, minIntervalMs: number): Promise<boolean> {
    const result = await this.db.userDevice.updateMany({
      where: { id, tenantId, userId, lastSeenAt: { lt: new Date(now.getTime() - minIntervalMs) } },
      data: { lastSeenAt: now, ...(ip && { lastIp: ip }) },
    })
    return result.count === 1
  }

  async rename(tenantId: number, userId: number, id: number, label: string | null): Promise<boolean> {
    return (await this.db.userDevice.updateMany({ where: { id, tenantId, userId }, data: { label } })).count === 1
  }

  async acknowledge(tenantId: number, userId: number, id: number, now = new Date()): Promise<boolean> {
    return (await this.db.userDevice.updateMany({ where: { id, tenantId, userId, acknowledgedAt: null }, data: { acknowledgedAt: now } })).count === 1
  }

  async remove(tenantId: number, userId: number, id: number): Promise<boolean> {
    return (await this.db.userDevice.deleteMany({ where: { id, tenantId, userId } })).count === 1
  }

  /** New-device alerts the user has not answered yet (recent ones only). */
  pendingAlerts(tenantId: number, userId: number, since: Date): Promise<UserDeviceRow[]> {
    return this.db.userDevice.findMany({
      where: { tenantId, userId, alerted: true, acknowledgedAt: null, firstSeenAt: { gte: since } },
      select: SELECT, orderBy: { firstSeenAt: 'desc' }, take: 5,
    })
  }

  async policy(tenantId: number): Promise<DevicePolicy> {
    const row = await this.db.tenantDevicePolicy.findUnique({ where: { tenantId } })
    return row
      ? { retentionDays: row.retentionDays, newDeviceAlertEnabled: row.newDeviceAlertEnabled }
      : { retentionDays: DEFAULT_RETENTION_DAYS, newDeviceAlertEnabled: true }
  }

  async savePolicy(tenantId: number, policy: DevicePolicy): Promise<DevicePolicy> {
    await this.db.tenantDevicePolicy.upsert({ where: { tenantId }, create: { tenantId, ...policy }, update: policy })
    return this.policy(tenantId)
  }

  /** Deletes devices unused for longer than their tenant's retention (default when the tenant has no policy). */
  async purgeExpired(): Promise<number> {
    return this.db.$executeRaw(Prisma.sql`
      DELETE d FROM user_devices d
      LEFT JOIN tenant_device_policies p ON p.tenant_id = d.tenant_id
      WHERE d.last_seen_at < DATE_SUB(NOW(3), INTERVAL COALESCE(p.retention_days, ${DEFAULT_RETENTION_DAYS}) DAY)
    `)
  }

  private reportWhere(tenantId: number, filter: DeviceReportFilter): Prisma.Sql {
    const parts = [
      Prisma.sql`d.tenant_id = ${tenantId}`,
      Prisma.sql`u.deleted_at IS NULL`,
      filter.onlyNew ? Prisma.sql`d.first_seen_at >= ${filter.since}` : Prisma.sql`d.last_seen_at >= ${filter.since}`,
    ]
    if (filter.authMethod) parts.push(Prisma.sql`d.last_auth_method = ${filter.authMethod}`)
    if (filter.search) {
      const like = `%${filter.search.replace(/[\\%_]/g, char => `\\${char}`)}%`
      parts.push(Prisma.sql`(u.name LIKE ${like} OR u.email LIKE ${like} OR d.last_ip LIKE ${like})`)
    }
    return Prisma.join(parts, ' AND ')
  }

  async report(tenantId: number, filter: DeviceReportFilter): Promise<{ rows: DeviceReportRow[]; total: number }> {
    const where = this.reportWhere(tenantId, filter)
    const [rows, count] = await Promise.all([
      this.db.$queryRaw<DeviceReportRow[]>(Prisma.sql`
        SELECT d.id AS deviceId, d.user_id AS userId, u.name AS userName, u.email AS userEmail, d.browser, d.os, d.label,
               d.first_seen_at AS firstSeenAt, d.last_seen_at AS lastSeenAt, d.last_ip AS lastIp,
               d.last_auth_method AS lastAuthMethod, d.login_count AS loginCount
        FROM user_devices d JOIN users u ON u.id = d.user_id AND u.tenant_id = d.tenant_id
        WHERE ${where}
        ORDER BY d.last_seen_at DESC, d.id DESC
        LIMIT ${filter.limit} OFFSET ${(filter.page - 1) * filter.limit}`),
      this.db.$queryRaw<Array<{ total: bigint | number }>>(Prisma.sql`
        SELECT COUNT(*) AS total FROM user_devices d JOIN users u ON u.id = d.user_id AND u.tenant_id = d.tenant_id WHERE ${where}`),
    ])
    return {
      rows: rows.map(row => ({ ...row, deviceId: num(row.deviceId), userId: num(row.userId), loginCount: num(row.loginCount) })),
      total: num(count[0]?.total),
    }
  }

  async reportSummary(tenantId: number, since: Date): Promise<DeviceReportSummary> {
    const [row] = await this.db.$queryRaw<Array<Record<keyof DeviceReportSummary, bigint | number | null>>>(Prisma.sql`
      SELECT COUNT(DISTINCT CASE WHEN d.last_seen_at >= ${since} THEN d.user_id END) AS usersWithDevices,
             SUM(d.last_seen_at >= ${since}) AS activeDevices,
             SUM(d.first_seen_at >= ${since}) AS newDevices,
             (SELECT COUNT(*) FROM (
                SELECT x.user_id FROM user_devices x JOIN users xu ON xu.id = x.user_id AND xu.deleted_at IS NULL
                WHERE x.tenant_id = ${tenantId} AND x.last_seen_at >= ${since}
                GROUP BY x.user_id HAVING COUNT(*) > ${MANY_DEVICES_THRESHOLD}) many) AS usersWithManyDevices
      FROM user_devices d JOIN users u ON u.id = d.user_id AND u.deleted_at IS NULL
      WHERE d.tenant_id = ${tenantId}`)
    return {
      usersWithDevices: num(row?.usersWithDevices), activeDevices: num(row?.activeDevices),
      newDevices: num(row?.newDevices), usersWithManyDevices: num(row?.usersWithManyDevices),
    }
  }

  /** Active browser-extension devices per user (metadata only), for the admin report. */
  async extensionCounts(tenantId: number, userIds: number[]): Promise<Map<number, number>> {
    if (!userIds.length) return new Map()
    const rows = await this.db.$queryRaw<Array<{ userId: number; total: bigint | number }>>(Prisma.sql`
      SELECT user_id AS userId, COUNT(*) AS total FROM vault_extension_devices
      WHERE tenant_id = ${tenantId} AND state = 'ACTIVE' AND user_id IN (${Prisma.join(userIds)})
      GROUP BY user_id`)
    return new Map(rows.map(row => [num(row.userId), num(row.total)]))
  }

  /** Platform view: numbers per tenant only — no IP, browser or user identity. */
  async platformSummary(since: Date): Promise<{ tenants: PlatformDeviceTenantRow[]; newPerDay: Array<{ day: string; total: number }> }> {
    const [tenants, days] = await Promise.all([
      this.db.$queryRaw<Array<Record<'tenantId' | 'usersWithDevices' | 'activeDevices' | 'newDevices' | 'usersWithManyDevices', bigint | number | null> & { tenantName: string | null }>>(Prisma.sql`
        SELECT t.id AS tenantId, t.name AS tenantName,
               COUNT(DISTINCT CASE WHEN d.last_seen_at >= ${since} THEN d.user_id END) AS usersWithDevices,
               COALESCE(SUM(d.last_seen_at >= ${since}), 0) AS activeDevices,
               COALESCE(SUM(d.first_seen_at >= ${since}), 0) AS newDevices,
               (SELECT COUNT(*) FROM (
                  SELECT x.user_id FROM user_devices x WHERE x.tenant_id = t.id AND x.last_seen_at >= ${since}
                  GROUP BY x.user_id HAVING COUNT(*) > ${MANY_DEVICES_THRESHOLD}) many) AS usersWithManyDevices
        FROM tenants t LEFT JOIN user_devices d ON d.tenant_id = t.id
        GROUP BY t.id, t.name
        ORDER BY activeDevices DESC, t.name ASC`),
      this.db.$queryRaw<Array<{ day: Date | string; total: bigint | number }>>(Prisma.sql`
        SELECT DATE(first_seen_at) AS day, COUNT(*) AS total FROM user_devices
        WHERE first_seen_at >= ${since} GROUP BY DATE(first_seen_at) ORDER BY day ASC`),
    ])
    return {
      tenants: tenants.map(row => ({
        tenantId: num(row.tenantId), tenantName: row.tenantName ?? '',
        usersWithDevices: num(row.usersWithDevices), activeDevices: num(row.activeDevices),
        newDevices: num(row.newDevices), usersWithManyDevices: num(row.usersWithManyDevices),
      })),
      newPerDay: days.map(row => ({ day: row.day instanceof Date ? row.day.toISOString().slice(0, 10) : String(row.day).slice(0, 10), total: num(row.total) })),
    }
  }
}
