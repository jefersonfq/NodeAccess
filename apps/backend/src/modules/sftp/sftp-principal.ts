import { AsyncLocalStorage } from 'node:async_hooks'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { sftpPrincipalSchema, type SftpPrincipal } from './sftp-agent-wire.js'

export const sftpPrincipal = new AsyncLocalStorage<SftpPrincipal>()
export function authenticatedSftpHandler(handler: (request: FastifyRequest, reply: FastifyReply) => Promise<void>): (request: FastifyRequest, reply: FastifyReply) => Promise<void> {
  return (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const user = request.jwtUser!
    // Only authenticated claims needed for current-session validation cross the process boundary.
    const principal = sftpPrincipalSchema.parse({
      sub: user.sub, tenantId: user.tenantId, role: user.role, isPlatformAdmin: user.isPlatformAdmin,
      canManageHosts: user.canManageHosts, canViewLiveSessions: user.canViewLiveSessions,
      sessionVersion: user.sessionVersion, sid: user.sid, platformTenantId: user.platformTenantId,
      actingTenantId: user.actingTenantId, impersonatedByUserId: user.impersonatedByUserId,
    })
    return sftpPrincipal.run(principal, () => handler(request, reply))
  }
}
