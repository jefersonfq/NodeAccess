/** NA-0226 — connected devices: profile (own), admin report/policy (own tenant) and platform summary (numbers only). */
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAdmin, requireAuth, requirePlatformAdmin } from '../../shared/guards.js'
import type { ReportQuery, UserDeviceService } from './user-device.service.js'

const security = [{ bearerAuth: [] }]
const idParam = { type: 'object', required: ['id'], properties: { id: { type: 'integer', minimum: 1 } } } as const
const refParam = { type: 'object', required: ['ref'], properties: { ref: { type: 'string', pattern: '^[0-9a-f]{32}$' } } } as const
const revokedReply = { 200: { type: 'object', properties: { revoked: { type: 'integer' } } } } as const

/** Own sessions use the authentication tenant (a platform admin acting in a tenant keeps its own sessions). */
const me = (request: FastifyRequest): { tenantId: number; userId: number; sid?: string | undefined } => ({
  tenantId: request.jwtUser!.platformTenantId ?? request.jwtUser!.tenantId,
  userId: Number(request.jwtUser!.sub),
  sid: request.jwtUser!.sid,
})
const admin = (request: FastifyRequest): { tenantId: number; adminId: number; sid?: string | undefined } => ({
  tenantId: request.jwtUser!.tenantId, adminId: Number(request.jwtUser!.sub), sid: request.jwtUser!.sid,
})

/** Mounted at /auth/me. */
export function myDeviceRoutes(app: FastifyInstance, service: UserDeviceService): Promise<void> {
  const tags = ['Auth']
  app.get('/devices', { preHandler: [requireAuth], schema: { tags, summary: 'Meus dispositivos e sessões de login', security } },
    async request => { const w = me(request); return service.mine(w.tenantId, w.userId, w.sid) })

  app.get('/device-alerts', { preHandler: [requireAuth], schema: { tags, summary: 'Avisos de login em dispositivo novo', security } },
    async request => { const w = me(request); return { alerts: await service.pendingAlerts(w.tenantId, w.userId, w.sid) } })

  app.delete<{ Params: { ref: string } }>('/login-sessions/:ref', {
    preHandler: [requireAuth], schema: { tags, summary: 'Desconectar uma sessão própria', security, params: refParam },
  }, async (request, reply) => {
    const w = me(request)
    await service.revokeOwnSession(w.tenantId, w.userId, request.params.ref, w.sid)
    return reply.status(204).send()
  })

  app.post('/login-sessions/revoke-others', {
    preHandler: [requireAuth], schema: { tags, summary: 'Desconectar os outros dispositivos', security, response: revokedReply },
  }, async request => { const w = me(request); return service.revokeOtherSessions(w.tenantId, w.userId, w.sid) })

  app.patch<{ Params: { id: number }; Body: { label: string | null } }>('/devices/:id', {
    preHandler: [requireAuth],
    schema: { tags, summary: 'Renomear dispositivo', security, params: idParam,
      body: { type: 'object', required: ['label'], additionalProperties: false, properties: { label: { type: ['string', 'null'], maxLength: 60 } } } },
  }, async (request, reply) => {
    const w = me(request)
    await service.rename(w.tenantId, w.userId, request.params.id, request.body.label)
    return reply.status(204).send()
  })

  app.post<{ Params: { id: number } }>('/devices/:id/acknowledge', {
    preHandler: [requireAuth], schema: { tags, summary: 'Confirmar aviso de dispositivo novo', security, params: idParam },
  }, async (request, reply) => {
    const w = me(request)
    await service.acknowledge(w.tenantId, w.userId, request.params.id)
    return reply.status(204).send()
  })

  app.post<{ Params: { id: number } }>('/devices/:id/forget', {
    preHandler: [requireAuth], schema: { tags, summary: 'Esquecer dispositivo (desconecta as sessões dele)', security, params: idParam, response: revokedReply },
  }, async request => { const w = me(request); return service.forgetOwn(w.tenantId, w.userId, request.params.id, w.sid) })
  return Promise.resolve()
}

/** Mounted at /reports/devices. */
export function deviceReportRoutes(app: FastifyInstance, service: UserDeviceService): Promise<void> {
  const tags = ['Reports']
  app.get<{ Querystring: ReportQuery }>('/', {
    preHandler: [requireAuth, requireAdmin],
    schema: { tags, summary: 'Relatório de dispositivos do tenant', security,
      querystring: { type: 'object', additionalProperties: false, properties: {
        periodDays: { type: 'integer', minimum: 1, maximum: 365 }, search: { type: 'string', maxLength: 120 },
        authMethod: { type: 'string', maxLength: 20 }, onlyNew: { type: 'boolean' },
        page: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 500 },
      } } },
  }, async request => service.report(request.jwtUser!.tenantId, request.query))

  app.post<{ Params: { id: number } }>('/:id/disconnect', {
    preHandler: [requireAuth, requireAdmin], schema: { tags, summary: 'Desconectar as sessões de um dispositivo', security, params: idParam, response: revokedReply },
  }, async request => { const w = admin(request); return service.adminDisconnect(w.tenantId, w.adminId, request.params.id, w.sid) })

  app.post<{ Params: { id: number } }>('/:id/forget', {
    preHandler: [requireAuth, requireAdmin], schema: { tags, summary: 'Esquecer um dispositivo', security, params: idParam, response: revokedReply },
  }, async request => { const w = admin(request); return service.adminForget(w.tenantId, w.adminId, request.params.id, w.sid) })
  return Promise.resolve()
}

/** Mounted at /device-policy. */
export function devicePolicyRoutes(app: FastifyInstance, service: UserDeviceService): Promise<void> {
  const tags = ['AuthPolicy']
  const policy = { type: 'object', properties: { retentionDays: { type: 'integer' }, newDeviceAlertEnabled: { type: 'boolean' } } } as const
  app.get('/', { preHandler: [requireAuth, requireAdmin], schema: { tags, summary: 'Política de dispositivos do tenant', security, response: { 200: policy } } },
    async request => service.getPolicy(request.jwtUser!.tenantId))
  app.put<{ Body: { retentionDays: number; newDeviceAlertEnabled: boolean } }>('/', {
    preHandler: [requireAuth, requireAdmin],
    schema: { tags, summary: 'Atualizar política de dispositivos do tenant', security, response: { 200: policy },
      body: { type: 'object', required: ['retentionDays', 'newDeviceAlertEnabled'], additionalProperties: false, properties: {
        retentionDays: { type: 'integer' }, newDeviceAlertEnabled: { type: 'boolean' } } } },
  }, async request => service.savePolicy(request.jwtUser!.tenantId, Number(request.jwtUser!.sub), request.body))
  return Promise.resolve()
}

/** Mounted at /platform/devices. */
export function platformDeviceRoutes(app: FastifyInstance, service: UserDeviceService): Promise<void> {
  app.get<{ Querystring: { periodDays?: number } }>('/summary', {
    preHandler: [requirePlatformAdmin],
    schema: { tags: ['Platform'], summary: 'Dispositivos por tenant (só números)', security,
      querystring: { type: 'object', additionalProperties: false, properties: { periodDays: { type: 'integer', minimum: 1, maximum: 365 } } } },
  }, async request => service.platformSummary(request.query.periodDays))
  return Promise.resolve()
}
