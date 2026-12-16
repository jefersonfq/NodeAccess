import { describe, expect, it, vi } from 'vitest'
import type { Redis } from 'ioredis'
import { RadiusHistoryService } from './radius-history.service.js'

function fixture(records: string[] = []) {
  const pipeline = { lpush: vi.fn(), ltrim: vi.fn(), expire: vi.fn(), exec: vi.fn().mockResolvedValue([]) }
  pipeline.lpush.mockReturnValue(pipeline); pipeline.ltrim.mockReturnValue(pipeline); pipeline.expire.mockReturnValue(pipeline)
  const redis = { multi: vi.fn(() => pipeline), lrange: vi.fn().mockResolvedValue(records) }
  return { service: new RadiusHistoryService(redis as unknown as Redis), redis, pipeline }
}
describe('RADIUS operational history', () => {
  it('records only projected attempt fields, bounded by count and retention', async () => {
    const { service, pipeline } = fixture()
    await service.record('login', { tenantId: 7, transport: 'tls', endpoint: 'secondary', status: 'accept', category: 'response', durationMs: 42.3 })
    expect(pipeline.ltrim).toHaveBeenCalledWith('radius:history:7', 0, 89)
    expect(pipeline.expire).toHaveBeenCalledWith('radius:history:7', 604800)
    expect(pipeline.lpush).toHaveBeenCalledWith('radius:history:7', expect.stringContaining('"latencyMs":42'))
    const serialized = String(pipeline.lpush.mock.calls[0]![1])
    expect(Object.keys(JSON.parse(serialized) as object).sort()).toEqual(['timestamp', 'source', 'status', 'transport', 'endpoint', 'latencyMs', 'category'].sort())
  })
  it('filters expired/malformed rows and strips unexpected private fields', async () => {
    const valid = { timestamp: new Date().toISOString(), source: 'test', status: 'unavailable', transport: 'udp', endpoint: 'primary', latencyMs: 500, category: 'security', secret: 'DO_NOT_RETURN' }
    const { service, redis } = fixture([JSON.stringify(valid), '{invalid', JSON.stringify({ ...valid, timestamp: '2000-01-01T00:00:00Z' }), JSON.stringify({ ...valid, category: 'private raw diagnostics' })])
    const result = await service.list(7)
    expect(result.entries).toHaveLength(1); expect(JSON.stringify(result)).not.toContain('DO_NOT_RETURN')
    expect(redis.lrange).toHaveBeenCalledWith('radius:history:7', 0, 89)
  })
  it('surfaces unavailable history without guessing success or reading another tenant', async () => {
    const { service, redis } = fixture(); redis.lrange.mockRejectedValueOnce(new Error('Redis unavailable'))
    await expect(service.list(8)).rejects.toThrow('Redis unavailable')
    expect(redis.lrange).toHaveBeenCalledWith('radius:history:8', 0, 89)
    await expect(service.list(-1)).rejects.toThrow('Invalid history scope')
  })
})
