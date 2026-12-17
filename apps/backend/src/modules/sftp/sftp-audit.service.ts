import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { Prisma, type PrismaClient } from '@prisma/client'
import { projectSftpAudit, type SftpAuditProjection } from '@nodeaccess/shared'
import type { JwtPayload } from '../../shared/guards.js'
import { AppError, NotFoundError } from '../../shared/errors.js'
import type { SftpService } from './sftp.service.js'

export interface SftpAuditFilters { hostId?: number; actorId?: number; source?: 'transfer' | 'legacy'; from?: string; to?: string; cursor?: string }
interface AuditRow { id: string; source: 'transfer' | 'legacy'; actorId: number; hostId: number; timestamp: Date; payload: unknown }
interface Cursor { upper: string; at: string; source: string; id: string; binding: string; expires: number }
interface AuditPublicRow {
  id: string; source: 'transfer' | 'legacy'; actorId: number; actorNameCurrent: string | null; hostId: number; hostNameCurrent: string | null
  timestamp: string; family: SftpAuditProjection['family']; result: SftpAuditProjection['result']; action: string | null; path: string | null
  detailsAllowed: boolean; fields?: SftpAuditProjection['fields']
}
const PAGE_SIZE = 20
const badCursor = (): AppError => new AppError('A consulta expirou ou mudou. Atualize o relatório.', 422, 'SFTP_AUDIT_CURSOR_INVALID')

/** Historical tenant scope is independent of today's actor/host membership. */
export class SftpAuditService {
  constructor(private readonly db: PrismaClient, private readonly sftp: SftpService, private readonly cursorSecret: string) {}
  private binding(user: JwtPayload, filters: SftpAuditFilters): string {
    return createHash('sha256').update(JSON.stringify([user.tenantId, user.sub, filters.hostId ?? null, filters.actorId ?? null, filters.source ?? null, filters.from ?? null, filters.to ?? null])).digest('hex')
  }
  private sign(value: string): Buffer { return createHmac('sha256', this.cursorSecret).update('sftp-audit-cursor\0').update(value).digest() }
  private encode(cursor: Cursor): string { const value = Buffer.from(JSON.stringify(cursor)).toString('base64url'); return `${value}.${this.sign(value).toString('base64url')}` }
  private decode(value: string, binding: string): Cursor {
    try {
      if (value.length > 2048) throw badCursor()
      const parts = value.split('.'), signature = Buffer.from(parts[1] ?? '', 'base64url'), expected = this.sign(parts[0] ?? '')
      if (parts.length !== 2 || signature.length !== expected.length || !timingSafeEqual(signature, expected)) throw badCursor()
      const cursor = JSON.parse(Buffer.from(parts[0]!, 'base64url').toString()) as Cursor
      if (cursor.binding !== binding || cursor.expires <= Date.now() || !Number.isFinite(Date.parse(cursor.at)) || !Number.isFinite(Date.parse(cursor.upper))) throw badCursor()
      return cursor
    } catch { throw badCursor() }
  }
  private sources(tenantId: number): Prisma.Sql {
    // Only server-produced legacy SFTP payloads with a recorded tenant qualify. No historical backfill.
    const json = Prisma.sql`IF(JSON_VALID(details), details, '{}')`
    return Prisma.sql`(
      SELECT CONVERT(id USING utf8mb4) COLLATE utf8mb4_unicode_ci AS id, _utf8mb4'transfer' COLLATE utf8mb4_unicode_ci AS source, actor_id AS actorId, host_id AS hostId, created_at AS timestamp, CONVERT(payload USING utf8mb4) COLLATE utf8mb4_unicode_ci AS payload
      FROM sftp_transfer_events WHERE tenant_id = ${tenantId}
      UNION ALL
      SELECT CONVERT(id USING utf8mb4) COLLATE utf8mb4_unicode_ci AS id, _utf8mb4'legacy' COLLATE utf8mb4_unicode_ci AS source, admin_id AS actorId, target_id AS hostId, timestamp, CONVERT(${json} USING utf8mb4) COLLATE utf8mb4_unicode_ci AS payload
      FROM admin_logs WHERE action = 'SFTP_OPERATION' AND target_type = 'Host'
        AND JSON_TYPE(JSON_EXTRACT(${json}, '$.tenantId')) = 'INTEGER'
        AND JSON_EXTRACT(${json}, '$.tenantId') = ${tenantId}
        AND JSON_UNQUOTE(JSON_EXTRACT(${json}, '$.provider')) = 'sftp'
    ) AS events`
  }
  async list(user: JwtPayload, filters: SftpAuditFilters): Promise<{ data: AuditPublicRow[]; upper: string; nextCursor: string | null; historicalScope: 'recorded-tenant-only' }> {
    const binding = this.binding(user, filters), cursor = filters.cursor ? this.decode(filters.cursor, binding) : undefined
    const upper = cursor?.upper ?? new Date().toISOString()
    const clauses = [Prisma.sql`timestamp <= ${new Date(upper)}`]
    if (filters.hostId) clauses.push(Prisma.sql`hostId = ${filters.hostId}`)
    if (filters.actorId) clauses.push(Prisma.sql`actorId = ${filters.actorId}`)
    if (filters.source) clauses.push(Prisma.sql`source = ${filters.source}`)
    if (filters.from) clauses.push(Prisma.sql`timestamp >= ${new Date(filters.from)}`)
    if (filters.to) clauses.push(Prisma.sql`timestamp <= ${new Date(filters.to)}`)
    if (cursor) clauses.push(Prisma.sql`(timestamp < ${new Date(cursor.at)} OR (timestamp = ${new Date(cursor.at)} AND (source < ${cursor.source} OR (source = ${cursor.source} AND id < ${cursor.id}))))`)
    const candidates = await this.db.$queryRaw<AuditRow[]>(Prisma.sql`SELECT * FROM ${this.sources(user.tenantId)} WHERE ${Prisma.join(clauses, ' AND ')} ORDER BY timestamp DESC, source DESC, id DESC LIMIT ${PAGE_SIZE + 1}`)
    const rows = candidates.slice(0, PAGE_SIZE), last = rows.at(-1)
    const data = await Promise.all(rows.map(row => this.project(user, row, false)))
    return { data, upper, nextCursor: candidates.length > PAGE_SIZE && last ? this.encode({ upper, at: last.timestamp.toISOString(), source: last.source, id: last.id, binding, expires: cursor?.expires ?? Date.now() + 15 * 60_000 }) : null,
      historicalScope: 'recorded-tenant-only' as const }
  }
  async detail(user: JwtPayload, source: string, id: string): Promise<AuditPublicRow> {
    const rows = await this.db.$queryRaw<AuditRow[]>(Prisma.sql`SELECT * FROM ${this.sources(user.tenantId)} WHERE source = ${source} AND id = ${id} LIMIT 1`)
    if (!rows[0]) throw new NotFoundError()
    return this.project(user, rows[0], true)
  }
  private async project(user: JwtPayload, row: AuditRow, detail: boolean): Promise<AuditPublicRow> {
    const projected = projectSftpAudit(row.payload)
    let authorized = false
    try { await this.sftp.authorizeTransferHost(row.hostId, Number(user.sub), user.tenantId, user.role); authorized = true } catch { /* Historical summary remains; resource details fail closed. */ }
    const actor = await this.db.user.findFirst({ where: { id: row.actorId, tenantId: user.tenantId }, select: { name: true } })
    const host = authorized ? await this.db.host.findFirst({ where: { id: row.hostId, tenantId: user.tenantId }, select: { name: true } }) : null
    const fields = authorized ? projected.fields : {}
    if (authorized && typeof fields.destinationHostId === 'number') {
      try { await this.sftp.authorizeTransferHost(fields.destinationHostId, Number(user.sub), user.tenantId, user.role) }
      catch { delete fields.destinationPath; delete fields.destinationUsername; delete fields.errorMessage; delete fields.diffPreviewMasked }
    }
    const path = fields.finalPath ?? fields.requestedPath ?? fields.path
    const summary = { action: row.source === 'transfer' ? 'upload' : typeof fields.action === 'string' ? fields.action : null,
      path: typeof path === 'string' ? path : null }
    return { id: row.id, source: row.source, actorId: row.actorId, actorNameCurrent: actor?.name ?? null, hostId: row.hostId, hostNameCurrent: host?.name ?? null,
      timestamp: row.timestamp.toISOString(), family: projected.family, result: projected.result, ...summary, detailsAllowed: authorized, ...(detail ? { fields } : {}) }
  }
}
