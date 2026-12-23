import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import { DEVICE_COOKIE, deviceContext, deviceCookieHook, deviceHash, deviceSetCookie, newDeviceToken, readDeviceCookie } from './device-cookie.js'

const token = 'A'.repeat(43)

describe('NA-0226 device cookie', () => {
  it('reads only a well-formed na_device value among other cookies', () => {
    expect(readDeviceCookie(`a=1; ${DEVICE_COOKIE}=${token}; b=2`)).toBe(token)
    expect(readDeviceCookie(`${DEVICE_COOKIE}=short`)).toBeNull()
    expect(readDeviceCookie(`${DEVICE_COOKIE}=${'A'.repeat(42)}%`)).toBeNull()
    expect(readDeviceCookie(`x${DEVICE_COOKIE}=${token}`)).toBeNull()
    expect(readDeviceCookie(undefined)).toBeNull()
  })
  it('creates 256-bit tokens and stores only a domain-separated SHA-256', () => {
    const value = newDeviceToken()
    expect(value).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(newDeviceToken()).not.toBe(value)
    expect(deviceHash(value)).toMatch(/^[0-9a-f]{64}$/)
    expect(deviceHash(value)).not.toContain(value)
  })
  it('builds an HttpOnly, SameSite=Strict cookie scoped to the auth API, Secure on HTTPS', () => {
    const cookie = deviceSetCookie(token, true)
    expect(cookie).toContain(`${DEVICE_COOKIE}=${token}`)
    expect(cookie).toContain('HttpOnly'); expect(cookie).toContain('SameSite=Strict'); expect(cookie).toContain('Path=/api/v1/auth'); expect(cookie).toContain('Secure')
    expect(deviceSetCookie(token, false)).not.toContain('Secure')
  })
  it('sets the cookie only after a successful login that recognised the device, keeping other cookies', async () => {
    const app = Fastify()
    app.addHook('onSend', deviceCookieHook('http://localhost'))
    app.post<{ Querystring: { recognize?: string; fail?: string } }>('/login', (request, reply) => {
      const context = deviceContext(request)
      expect(deviceContext(request)).toBe(context)
      if (request.query.recognize) context.recognized = true
      reply.header('set-cookie', 'other=1')
      return reply.status(request.query.fail ? 401 : 200).send({ ok: true })
    })
    try {
      const fresh = await app.inject({ method: 'POST', url: '/login?recognize=1' })
      const cookies = [fresh.headers['set-cookie']].flat()
      expect(cookies).toContain('other=1')
      expect(cookies.some(c => String(c).startsWith(`${DEVICE_COOKIE}=`))).toBe(true)
      expect(fresh.body).not.toContain(DEVICE_COOKIE)

      const known = await app.inject({ method: 'POST', url: '/login?recognize=1', headers: { cookie: `${DEVICE_COOKIE}=${token}` } })
      expect([known.headers['set-cookie']].flat().find(c => String(c).startsWith(DEVICE_COOKIE))).toContain(`${DEVICE_COOKIE}=${token};`)

      const notRecognized = await app.inject({ method: 'POST', url: '/login' })
      expect([notRecognized.headers['set-cookie']].flat()).toEqual(['other=1'])
      const failed = await app.inject({ method: 'POST', url: '/login?recognize=1&fail=1' })
      expect([failed.headers['set-cookie']].flat()).toEqual(['other=1'])
    } finally { await app.close() }
  })
})
