import type { Redis } from 'ioredis'
import type { RadiusAttempt } from './radius-resilient-client.js'

export interface RadiusHistoryEntry {
  timestamp: string
  source: 'login' | 'test'
  status: 'accepted' | 'rejected' | 'unavailable'
  transport: 'udp' | 'tls'
  endpoint: 'primary' | 'secondary'
  latencyMs: number
  category: 'unavailable' | 'security' | 'invalid' | 'capacity' | null
}
const RETENTION_SECONDS = 7 * 24 * 60 * 60
export class RadiusHistoryService {
  constructor(private readonly redis: Pick<Redis, 'multi' | 'lrange'>) {}
  async record(source: RadiusHistoryEntry['source'], attempt: RadiusAttempt): Promise<void> {
    const category = attempt.status === 'accept' || attempt.status === 'reject' ? null
      : ['unavailable', 'security', 'invalid', 'capacity'].includes(attempt.category) ? attempt.category as RadiusHistoryEntry['category'] : 'invalid'
    const entry: RadiusHistoryEntry = {
      timestamp: new Date().toISOString(), source,
      status: attempt.status === 'accept' ? 'accepted' : attempt.status === 'reject' ? 'rejected' : 'unavailable',
      transport: attempt.transport, endpoint: attempt.endpoint,
      latencyMs: Math.max(0, Math.min(10000, Math.round(attempt.durationMs))), category,
    }
    const key = this.key(attempt.tenantId)
    await this.redis.multi().lpush(key, JSON.stringify(entry)).ltrim(key, 0, 89).expire(key, RETENTION_SECONDS).exec()
  }
  async list(tenantId: number): Promise<{ entries: RadiusHistoryEntry[] }> {
    const records = await this.redis.lrange(this.key(tenantId), 0, 89)
    const entries: RadiusHistoryEntry[] = []
    for (const record of records) {
      try {
        const v = JSON.parse(record) as RadiusHistoryEntry
        const age = Date.now() - Date.parse(v.timestamp)
        if (!Number.isFinite(age) || age < -60000 || age > RETENTION_SECONDS * 1000
          || !['login', 'test'].includes(v.source) || !['accepted', 'rejected', 'unavailable'].includes(v.status)
          || !['udp', 'tls'].includes(v.transport) || !['primary', 'secondary'].includes(v.endpoint)
          || !Number.isFinite(v.latencyMs) || v.latencyMs < 0 || v.latencyMs > 10000
          || (v.category !== null && !['unavailable', 'security', 'invalid', 'capacity'].includes(v.category))) continue
        // Explicit projection also excludes unexpected fields in old/corrupt records.
        entries.push({ timestamp: new Date(v.timestamp).toISOString(), source: v.source, status: v.status,
          transport: v.transport, endpoint: v.endpoint, latencyMs: v.latencyMs, category: v.category })
      } catch { /* malformed history must not expose raw Redis values */ }
    }
    return { entries }
  }
  private key(tenantId: number): string {
    if (!Number.isSafeInteger(tenantId) || tenantId < 1) throw new Error('Invalid history scope')
    return `radius:history:${tenantId}`
  }
}
