/**
 * NA-0226 — opaque device cookie. A random 256-bit value in an HttpOnly cookie recognises the browser across
 * logins; only its SHA-256 (domain-separated) is stored. It is not a credential: it never authorises anything,
 * it only tells a known browser from a new one. No fingerprinting.
 */
import { createHash, randomBytes } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'

export const DEVICE_COOKIE = 'na_device'
const COOKIE_PATH = '/api/v1/auth'
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60
const TOKEN = /^[A-Za-z0-9_-]{43}$/

/** Per-request device context; the login flow marks it `recognized` once the device row was written. */
export interface LoginDeviceContext {
  token: string
  fresh: boolean
  recognized?: boolean
}

const contexts = new WeakMap<FastifyRequest, LoginDeviceContext>()

export function readDeviceCookie(header: string | undefined): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const at = part.indexOf('=')
    if (at < 0 || part.slice(0, at).trim() !== DEVICE_COOKIE) continue
    const value = part.slice(at + 1).trim()
    return TOKEN.test(value) ? value : null
  }
  return null
}

export function newDeviceToken(): string {
  return randomBytes(32).toString('base64url')
}

export function deviceHash(token: string): string {
  return createHash('sha256').update(`nodeaccess-device:${token}`).digest('hex')
}

/** The device context of this request (reused if already created, e.g. by a nested helper). */
export function deviceContext(request: FastifyRequest): LoginDeviceContext {
  const existing = contexts.get(request)
  if (existing) return existing
  const cookie = readDeviceCookie(request.headers.cookie)
  const context: LoginDeviceContext = cookie ? { token: cookie, fresh: false } : { token: newDeviceToken(), fresh: true }
  contexts.set(request, context)
  return context
}

export function deviceSetCookie(token: string, secure: boolean): string {
  return `${DEVICE_COOKIE}=${token}; Max-Age=${MAX_AGE_SECONDS}; Path=${COOKIE_PATH}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`
}

const isSecure = (request: FastifyRequest, appUrl: string): boolean => request.protocol === 'https' || appUrl.startsWith('https://')

/**
 * onSend hook for the auth routes: (re)issues the cookie only when a login on this request recognised the
 * device, so failed logins, MFA steps and other routes never set it. Re-issuing renews its lifetime.
 */
export function deviceCookieHook(appUrl: string) {
  return (request: FastifyRequest, reply: FastifyReply, payload: unknown, done: (err: Error | null, value?: unknown) => void): void => {
    const context = contexts.get(request)
    if (context?.recognized && reply.statusCode < 300) {
      const previous = reply.getHeader('set-cookie')
      const cookie = deviceSetCookie(context.token, isSecure(request, appUrl))
      reply.header('set-cookie', previous === undefined ? cookie : [...(Array.isArray(previous) ? previous : [String(previous)]), cookie])
    }
    done(null, payload)
  }
}
