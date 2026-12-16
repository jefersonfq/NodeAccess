import { describe, it, expect, vi } from 'vitest'
import { RadiusResilientClient, type RadiusAttempt } from './radius-resilient-client.js'
import type { RadiusServerConfig } from './radius-config.js'
import { RadiusUnavailableError } from './radius-client.js'
const config = { tenantId: 1, address: '127.0.0.1', port: 1812, secret: 's'.repeat(32), timeoutMs: 1000, secondary: { address: '127.0.0.2', port: 1812 } }
describe('RADIUS same-transport failover', () => {
  it('uses secondary only after unavailable and bounds total timeout', async () => {
    const authenticate = vi.fn().mockRejectedValueOnce(new RadiusUnavailableError()).mockResolvedValueOnce('accept')
    const observer = vi.fn()
    expect(await new RadiusResilientClient(observer, { authenticate }).authenticate(config, 'u', 'p')).toBe('accept')
    expect((authenticate.mock.calls[0]![0] as RadiusServerConfig).timeoutMs).toBeLessThanOrEqual(500)
    expect((authenticate.mock.calls[1]![0] as RadiusServerConfig).address).toBe('127.0.0.2')
    expect(observer.mock.calls.map(c => (c[0] as RadiusAttempt).endpoint)).toEqual(['primary', 'secondary'])
  })
  it.each(['reject', 'challenge'])('never retries authoritative %s', async result => {
    const authenticate = vi.fn().mockResolvedValue(result)
    expect(await new RadiusResilientClient(undefined, { authenticate }).authenticate(config, 'u', 'p')).toBe(result)
    expect(authenticate).toHaveBeenCalledTimes(1)
  })
  it('shares the tenant concurrency cap across client instances and releases it', async () => {
    const releases: Array<() => void> = []
    const authenticate = (): Promise<'accept'> => new Promise(resolve => { releases.push(() => resolve('accept')) })
    const first = new RadiusResilientClient(undefined, { authenticate })
    const second = new RadiusResilientClient(undefined, { authenticate })
    const pending = Array.from({ length: 8 }, (_, index) => (index % 2 ? first : second).authenticate(config, 'u', 'p'))
    await expect(second.authenticate(config, 'u', 'p')).rejects.toMatchObject({ category: 'capacity' })
    releases.forEach(release => release()); await Promise.all(pending)
    const after = second.authenticate(config, 'u', 'p'); releases.at(-1)!(); await expect(after).resolves.toBe('accept')
  })
  it('never retries security failures or downgrades TLS', async () => {
    const udp = { authenticate: vi.fn() }, tls = { authenticate: vi.fn().mockRejectedValue(new RadiusUnavailableError('security')) }
    await expect(new RadiusResilientClient(undefined, udp, tls).authenticate({ ...config, transport: 'tls' }, 'u', 'p')).rejects.toThrow()
    expect(udp.authenticate).not.toHaveBeenCalled(); expect(tls.authenticate).toHaveBeenCalledTimes(1)
  })
})
