import { assertCurrentUserSession } from '../modules/auth/current-session.js'
import { assertTrialHttpAccess, assertTrialUserAccess } from '../modules/trials/trial-policy.js'
import type { FastifyRequest, FastifyReply } from 'fastify'
import { UnauthorizedError, ForbiddenError } from './errors.js'

export interface JwtPayload {
  sub: string           // user id (stringificado)
  email: string
  role: 'admin' | 'user'
  isPlatformAdmin: boolean
  tenantId: number
  platformTenantId?: number
  actingTenantId?: number
  impersonatedByUserId?: number
  canManageHosts: boolean
  canViewLiveSessions: boolean
  avatarUrl?: string | null
  avatarVersion?: string | null
  forcePasswordChange: boolean
  sessionVersion?: number
  /** NA-0187: login session id (the refresh token jti); absent in delegated and older tokens. */
  sid?: string
  stage: 'authenticated'
}

export interface TempTokenPayload {
  sub: string
  tenantId: number
  authMethod?: AuthMethod
  /** RADIUS pilot binds pending MFA to the user's revocation version. */
  sessionVersion?: number
  stage: 'mfa_pending' | 'mfa_setup'
}

export interface RefreshTokenPayload {
  sub: string
  jti: string
  authMethod?: AuthMethod
  sessionVersion?: number
  stage: 'refresh'
}

export type AuthMethod = 'local' | 'ldap' | 'radius' | 'oidc' | 'google' | 'break_glass'

declare module 'fastify' {
  interface FastifyRequest {
    jwtUser?: JwtPayload
  }
}

export async function requireAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  try {
    const payload = await request.jwtVerify<JwtPayload>()
    if (payload.stage !== 'authenticated') throw new Error('Invalid token stage')
    request.jwtUser = payload
  } catch {
    throw new UnauthorizedError()
  }
  // Ending authentication is allowed even after the trial/user has been revoked.
  const authPath = request.url.split('?')[0]?.replace(/\/$/, '')
  if (request.method === 'POST' && authPath === '/api/v1/auth/logout') return
  await assertCurrentUserSession(request.jwtUser)
  if (request.method === 'POST' && request.jwtUser.isPlatformAdmin && authPath === '/api/v1/auth/platform/exit-tenant') return
  const trial = await assertTrialUserAccess(request.jwtUser.tenantId, Number(request.jwtUser.sub), request.jwtUser.sessionVersion)
  await assertTrialHttpAccess(request.jwtUser.tenantId, request.method, request.url, trial)
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  await requireAuth(request, reply)
  if (request.jwtUser?.role !== 'admin') {
    throw new ForbiddenError('Acesso restrito a administradores')
  }
}

export async function requireHostManager(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  await requireAuth(request, reply)
  if (request.jwtUser?.role !== 'admin' && request.jwtUser?.canManageHosts !== true) {
    throw new ForbiddenError('Acesso restrito à administração de hosts')
  }
}

export async function requireLiveSessionsViewer(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  await requireAuth(request, reply)
  if (request.jwtUser?.role !== 'admin' && request.jwtUser?.canViewLiveSessions !== true) {
    throw new ForbiddenError('Acesso restrito a sessoes abertas')
  }
}

export async function requirePlatformAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  await requireAuth(request, reply)
  if (!request.jwtUser?.isPlatformAdmin) {
    throw new ForbiddenError('Acesso restrito a administradores da plataforma')
  }
}

export function requireTenant(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const tenantSlug = request.headers['x-tenant-slug']
  if (!tenantSlug || typeof tenantSlug !== 'string') {
    return Promise.reject(new ForbiddenError('Tenant não identificado'))
  }
  return Promise.resolve()
}
