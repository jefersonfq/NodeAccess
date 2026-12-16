import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { radiusUdpLabAllowed } from './radius-transport-policy.js'

const primary = { address: '127.0.0.1', port: 1812 }
const secondary = { address: '10.0.0.2', port: 18120 }
beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'test'); vi.stubEnv('AUTH_RADIUS_UDP_LAB', 'true')
  vi.stubEnv('AUTH_RADIUS_UDP_LAB_ENDPOINTS', JSON.stringify([primary, secondary]))
})
afterEach(() => vi.unstubAllEnvs())
describe('UDP confined to explicit synthetic laboratory endpoints', () => {
  it('requires exact primary and secondary endpoints', () => {
    expect(radiusUdpLabAllowed()).toBe(true)
    expect(radiusUdpLabAllowed({ ...primary, secondary })).toBe(true)
    expect(radiusUdpLabAllowed({ ...primary, port: 1813 })).toBe(false)
    expect(radiusUdpLabAllowed({ ...primary, secondary: { ...secondary, address: '10.0.0.3' } })).toBe(false)
  })
  it.each(['production', 'development', ''])('never permits UDP in %s', mode => {
    vi.stubEnv('NODE_ENV', mode); expect(radiusUdpLabAllowed(primary)).toBe(false)
  })
  it.each(['', 'false', 'TRUE'])('requires explicit true opt-in (%s)', flag => {
    vi.stubEnv('AUTH_RADIUS_UDP_LAB', flag); expect(radiusUdpLabAllowed(primary)).toBe(false)
  })
  it.each(['', '{', 'null', '{}', '[]', '[null]', '[[]]', JSON.stringify(Array(65).fill(primary)), ' '.repeat(8193)])('rejects malformed or unbounded allowlist (case %#)', raw => {
    vi.stubEnv('AUTH_RADIUS_UDP_LAB_ENDPOINTS', raw); expect(radiusUdpLabAllowed()).toBe(false)
  })
  it.each([
    { address: '*' }, { address: '8.8.8.8' }, { address: '169.254.169.254' }, { address: '172.32.0.1' },
    { address: '192.167.0.1' }, { address: '::1' }, { port: 0 }, { port: 65536 }, { port: 1.5 },
    { port: '1812' }, { extra: true },
  ])('rejects invalid endpoint (case %#)', override => {
    vi.stubEnv('AUTH_RADIUS_UDP_LAB_ENDPOINTS', JSON.stringify([{ ...primary, ...override }]))
    expect(radiusUdpLabAllowed()).toBe(false)
  })
  it.each(['172.16.0.1', '172.31.0.1', '192.168.0.1'])('allows explicit private laboratory address %s', address => {
    const target = { ...primary, address }
    vi.stubEnv('AUTH_RADIUS_UDP_LAB_ENDPOINTS', JSON.stringify([target]))
    expect(radiusUdpLabAllowed(target)).toBe(true)
  })
})
