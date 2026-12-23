/**
 * NA-0187 — login sessions per refresh token, kept in Redis next to `refresh:<jti>` (whose format is unchanged).
 * Lets a tenant admin see who is online, from which IP, and disconnect one session. The jti never leaves the
 * server: callers get an opaque reference (a domain-separated hash).
 */
import { createHash } from 'node:crypto'
import type { Redis } from 'ioredis'
import type { AuthMethod } from '../../shared/guards.js'

const META_PREFIX = 'login-session:'
const INDEX_PREFIX = 'login-sessions:'
const REFRESH_PREFIX = 'refresh:'
const TOUCH_INTERVAL_MS = 60_000
const INDEX_RETENTION_MS = 31 * 24 * 60 * 60 * 1000
const INDEX_SCAN_LIMIT = 5000
const USER_SCAN_COUNT = 1000
const USER_AGENT_MAX = 256
export const ONLINE_WINDOW_MS = 15 * 60_000
const JTI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export interface LoginSessionRecord {
  userId: number; tenantId: number; authMethod: AuthMethod
  ip: string | null; userAgent: string | null; lastIp: string | null
  createdAt: number; lastSeenAt: number
  /** NA-0226 — recognised device (absent on sessions opened before it or when recognition failed). */
  deviceId?: number | null
}
export interface LoginSessionView {
  ref: string; authMethod: AuthMethod; ip: string | null; lastIp: string | null; userAgent: string | null
  createdAt: number; lastSeenAt: number; current: boolean; deviceId: number | null
}
export interface LoginSessionOwner { userId: number; tenantId: number; authMethod: AuthMethod; deviceId?: number | null }
export interface LoginSessionMeta { ip?: string; userAgent?: string }

export const isLoginSessionId = (value: unknown): value is string => typeof value === 'string' && JTI.test(value)
export function loginSessionRef(jti: string): string {
  return createHash('sha256').update(`nodeaccess-login-session-ref:${jti}`).digest('hex').slice(0, 32)
}
const clip = (value: string | undefined, max: number): string | null => (value ? value.slice(0, max) : null)

function parse(raw: string | null): LoginSessionRecord | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as LoginSessionRecord
    return Number.isSafeInteger(value.userId) && Number.isSafeInteger(value.tenantId) ? value : null
  } catch { return null }
}

export class LoginSessionRegistry {
  constructor(private readonly redis: Redis, private readonly now: () => number = Date.now) {}

  /** Called once per issued refresh token. Failures are the caller's to swallow: login never depends on this record. */
  async record(jti: string, owner: LoginSessionOwner, meta: LoginSessionMeta, ttlSeconds: number): Promise<void> {
    if (!isLoginSessionId(jti) || !Number.isSafeInteger(ttlSeconds) || ttlSeconds <= 0) return
    const now = this.now(), index = `${INDEX_PREFIX}${owner.tenantId}`
    const record: LoginSessionRecord = { userId: owner.userId, tenantId: owner.tenantId, authMethod: owner.authMethod, deviceId: owner.deviceId ?? null, ip: clip(meta.ip, 64), userAgent: clip(meta.userAgent, USER_AGENT_MAX), lastIp: clip(meta.ip, 64), createdAt: now, lastSeenAt: now }
    await this.redis.multi()
      .set(`${META_PREFIX}${jti}`, JSON.stringify(record), 'EX', ttlSeconds)
      .zadd(index, now, `${owner.userId}:${jti}`)
      .zremrangebyscore(index, 0, now - INDEX_RETENTION_MS)
      .exec()
    if (await this.redis.ttl(index) < ttlSeconds) await this.redis.expire(index, ttlSeconds)
  }

  /**
   * On refresh: last use and last IP, at most once a minute unless the IP changed. A session opened before
   * NA-0187 has no record yet; it gets one here, valid for what is left of its refresh token.
   */
  async touch(jti: string, owner: LoginSessionOwner, meta: LoginSessionMeta): Promise<void> {
    if (!isLoginSessionId(jti)) return
    const record = parse(await this.redis.get(`${META_PREFIX}${jti}`))
    if (!record) {
      const ttl = await this.redis.ttl(`${REFRESH_PREFIX}${jti}`)
      if (ttl > 0) await this.record(jti, owner, meta, ttl)
      return
    }
    if (record.userId !== owner.userId || record.tenantId !== owner.tenantId) return
    const now = this.now(), ip = clip(meta.ip, 64) ?? record.lastIp
    if (now - record.lastSeenAt < TOUCH_INTERVAL_MS && ip === record.lastIp) return
    await this.redis.multi()
      // XX: a record removed meanwhile (disconnect/logout) is never recreated, so no record outlives its refresh token.
      .set(`${META_PREFIX}${jti}`, JSON.stringify({ ...record, lastSeenAt: now, lastIp: ip }), 'KEEPTTL', 'XX')
      .zadd(`${INDEX_PREFIX}${record.tenantId}`, 'XX', now, `${record.userId}:${jti}`)
      .exec()
  }

  /** Normal logout: drop the record with the refresh token. */
  async forget(jti: string): Promise<void> {
    if (!isLoginSessionId(jti)) return
    const record = parse(await this.redis.get(`${META_PREFIX}${jti}`))
    await this.redis.del(`${META_PREFIX}${jti}`)
    if (record) await this.redis.zrem(`${INDEX_PREFIX}${record.tenantId}`, `${record.userId}:${jti}`)
  }

  /** Whether the refresh token behind an access token still exists (disconnect/logout remove it). */
  async isActive(jti: string): Promise<boolean> {
    return isLoginSessionId(jti) && await this.redis.exists(`${REFRESH_PREFIX}${jti}`) === 1
  }

  /** A tenant-wide top-N window can omit every session of a less active user.
   * Finish the scan before pruning. Redis may repeat members or return empty pages.
   */
  private async userMembers(index: string, userId: number, minScore: number): Promise<string[]> {
    const scores = new Map<string, number>()
    let cursor = '0'
    do {
      const [next, page] = await this.redis.zscan(index, cursor, 'MATCH', `${userId}:*`, 'COUNT', USER_SCAN_COUNT)
      cursor = next
      for (let i = 0; i < page.length; i += 2) {
        const score = Number(page[i + 1])
        if (score >= minScore) scores.set(page[i]!, score)
      }
    } while (cursor !== '0')
    return [...scores].sort(([a, x], [b, y]) => y - x || b.localeCompare(a)).map(([member]) => member)
  }

  /** Live entries of the tenant, pruning those whose refresh token or record is gone. */
  private async live(tenantId: number, minScore: number, userId?: number): Promise<Array<{ jti: string; record: LoginSessionRecord }>> {
    const index = `${INDEX_PREFIX}${tenantId}`
    const members = userId === undefined
      ? await this.redis.zrevrangebyscore(index, '+inf', minScore, 'LIMIT', 0, INDEX_SCAN_LIMIT)
      : await this.userMembers(index, userId, minScore)
    const result: Array<{ jti: string; record: LoginSessionRecord }> = []
    for (let start = 0; start < members.length; start += INDEX_SCAN_LIMIT) {
      result.push(...await this.liveBatch(index, tenantId, members.slice(start, start + INDEX_SCAN_LIMIT), userId))
    }
    return result
  }

  private async liveBatch(index: string, tenantId: number, members: string[], userId?: number): Promise<Array<{ jti: string; record: LoginSessionRecord }>> {
    const entries = members.map(member => {
      const at = member.indexOf(':')
      return { member, userId: Number(member.slice(0, at)), jti: member.slice(at + 1) }
    }).filter(e => isLoginSessionId(e.jti) && Number.isSafeInteger(e.userId) && (userId === undefined || e.userId === userId))
    if (!entries.length) return []
    const pipeline = this.redis.pipeline()
    for (const e of entries) pipeline.exists(`${REFRESH_PREFIX}${e.jti}`).get(`${META_PREFIX}${e.jti}`)
    const replies = (await pipeline.exec()) ?? []
    const alive: Array<{ jti: string; record: LoginSessionRecord }> = [], dead: string[] = []
    entries.forEach((e, i) => {
      const exists = replies[i * 2]?.[1], record = parse((replies[i * 2 + 1]?.[1] as string | null | undefined) ?? null)
      if (exists === 1 && record && record.tenantId === tenantId && record.userId === e.userId) alive.push({ jti: e.jti, record })
      else dead.push(e.member)
    })
    if (dead.length) await this.redis.zrem(index, ...dead)
    return alive
  }

  /** Users with a session used within the online window, with how many sessions each. */
  async online(tenantId: number): Promise<Array<{ userId: number; sessions: number; lastSeenAt: number }>> {
    const byUser = new Map<number, { userId: number; sessions: number; lastSeenAt: number }>()
    for (const { record } of await this.live(tenantId, this.now() - ONLINE_WINDOW_MS)) {
      const entry = byUser.get(record.userId) ?? { userId: record.userId, sessions: 0, lastSeenAt: 0 }
      entry.sessions++; entry.lastSeenAt = Math.max(entry.lastSeenAt, record.lastSeenAt)
      byUser.set(record.userId, entry)
    }
    return [...byUser.values()]
  }

  async list(tenantId: number, userId: number, currentJti?: string): Promise<LoginSessionView[]> {
    return (await this.live(tenantId, 0, userId)).map(({ jti, record }) => ({
      ref: loginSessionRef(jti), authMethod: record.authMethod, ip: record.ip, lastIp: record.lastIp, userAgent: record.userAgent,
      createdAt: record.createdAt, lastSeenAt: record.lastSeenAt, current: jti === currentJti, deviceId: record.deviceId ?? null,
    }))
  }

  /** NA-0226 — device of the session behind an access token (null when unknown). */
  async deviceOf(jti: string | undefined): Promise<number | null> {
    if (!isLoginSessionId(jti)) return null
    return parse(await this.redis.get(`${META_PREFIX}${jti}`))?.deviceId ?? null
  }

  /** NA-0226 — live sessions per recognised device of the tenant (for the admin report). */
  async liveByDevice(tenantId: number): Promise<Map<number, number>> {
    const counts = new Map<number, number>()
    for (const { record } of await this.live(tenantId, 0)) {
      if (typeof record.deviceId === 'number') counts.set(record.deviceId, (counts.get(record.deviceId) ?? 0) + 1)
    }
    return counts
  }

  /**
   * NA-0226 — disconnects every live session of the user matching `select` (never the current one).
   * Returns the opaque references so the caller can close the terminals those sessions opened.
   */
  async revokeWhere(tenantId: number, userId: number, select: (record: LoginSessionRecord) => boolean, currentJti?: string): Promise<Array<{ ref: string; record: LoginSessionRecord }>> {
    const targets = (await this.live(tenantId, 0, userId)).filter(e => e.jti !== currentJti && select(e.record))
    for (const target of targets) await this.drop(tenantId, userId, target.jti)
    return targets.map(target => ({ ref: loginSessionRef(target.jti), record: target.record }))
  }

  private async drop(tenantId: number, userId: number, jti: string): Promise<void> {
    await this.redis.del(`${REFRESH_PREFIX}${jti}`)
    await this.redis.del(`${META_PREFIX}${jti}`)
    await this.redis.zrem(`${INDEX_PREFIX}${tenantId}`, `${userId}:${jti}`)
  }

  /** Removes the refresh token first, so a racing refresh cannot mint another access token. */
  async revoke(tenantId: number, userId: number, ref: string, currentJti?: string): Promise<{ state: 'missing' } | { state: 'current' } | { state: 'revoked'; record: LoginSessionRecord }> {
    const target = (await this.live(tenantId, 0, userId)).find(e => loginSessionRef(e.jti) === ref)
    if (!target) return { state: 'missing' }
    if (target.jti === currentJti) return { state: 'current' }
    await this.drop(tenantId, userId, target.jti)
    return { state: 'revoked', record: target.record }
  }
}
