import type { FastifyInstance } from 'fastify'
import { requireAuth, requireAdmin } from '../../shared/guards.js'
import type { SftpAuditFilters, SftpAuditService } from './sftp-audit.service.js'
import { AppError } from '../../shared/errors.js'

export function sftpAuditRoutes(app: FastifyInstance, service: SftpAuditService): Promise<void> {
  const preHandler = [requireAuth, requireAdmin]
  app.get<{ Querystring: SftpAuditFilters }>('/audit', { preHandler,
    schema: { querystring: { type: 'object', additionalProperties: false, properties: {
      hostId: { type: 'integer', minimum: 1 }, actorId: { type: 'integer', minimum: 1 },
      source: { type: 'string', enum: ['transfer', 'legacy'] }, cursor: { type: 'string', maxLength: 2048 },
      from: { type: 'string', format: 'date-time' }, to: { type: 'string', format: 'date-time' },
    } } },
  }, async (request, reply) => {
    if (request.query.from && request.query.to && Date.parse(request.query.from) > Date.parse(request.query.to)) throw new AppError('Período inválido', 422, 'INVALID_PERIOD')
    return reply.send(await service.list(request.jwtUser!, request.query))
  })
  app.get<{ Params: { source: string; id: string } }>('/audit/:source/:id', { preHandler,
    schema: { params: { type: 'object', required: ['source', 'id'], additionalProperties: false, properties: {
      source: { type: 'string', enum: ['transfer', 'legacy'] }, id: { type: 'string', pattern: '^[a-zA-Z0-9-]{1,36}$' },
    } } },
  }, async (request, reply) => {
    return reply.send(await service.detail(request.jwtUser!, request.params.source, request.params.id))
  })
  return Promise.resolve()
}
