import type { FastifyInstance } from 'fastify'
import { requireAdmin, requireAuth } from '../../shared/guards.js'
import type { RadiusAdminService, RadiusUpdate } from './radius-admin.service.js'
import type { AuthRateLimitService } from './auth-rate-limit.service.js'

const publicConfig = {
  type: 'object', additionalProperties: false,
  required: ['enabled', 'source', 'readOnly', 'address', 'port', 'timeoutMs', 'hasSecret', 'recoveryReady', 'localLoginEnabled', 'ssoRequired', 'updatedAt', 'labUdpAllowed'],
  properties: {
    enabled: { type: 'boolean' }, source: { type: 'string', enum: ['database', 'file', 'none'] }, readOnly: { type: 'boolean' },
    address: { type: ['string', 'null'] }, port: { type: 'integer' }, timeoutMs: { type: 'integer' }, hasSecret: { type: 'boolean' },
    recoveryReady: { type: 'boolean' }, localLoginEnabled: { type: 'boolean' }, ssoRequired: { type: 'boolean' },
    updatedAt: { type: ['string', 'null'], format: 'date-time' },
    transport: { type: 'string', enum: ['udp', 'tls'] },
    labUdpAllowed: { type: 'boolean' },
    configurationState: { type: 'string', enum: ['valid', 'missing', 'corrupt', 'recovery'] }, canRecover: { type: 'boolean' },
    secondary: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false,
      required: ['address', 'port'], properties: { address: { type: 'string' }, port: { type: 'integer' }, serverName: { type: 'string' } } }] },
    tls: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false,
      required: ['serverName', 'hasCaCert', 'hasClientCert', 'hasClientKey'], properties: { serverName: { type: 'string' },
        hasCaCert: { type: 'boolean' }, hasClientCert: { type: 'boolean' }, hasClientKey: { type: 'boolean' } } }] },
  },
} as const

export function radiusAdminRoutes(app: FastifyInstance, service: RadiusAdminService, limiter: Pick<AuthRateLimitService, 'check'>): Promise<void> {
  const preHandler = [requireAuth, requireAdmin]
  app.get('/', { preHandler, schema: { response: { 200: publicConfig } } }, request => service.getPublic(request.jwtUser!.tenantId, Number(request.jwtUser!.sub)))
  app.put<{ Body: RadiusUpdate }>('/', { preHandler, bodyLimit: 65536, schema: { response: { 200: publicConfig }, body: {
    type: 'object', additionalProperties: false, required: ['enabled', 'address', 'port', 'timeoutMs'],
    properties: { enabled: { type: 'boolean' }, address: { type: 'string', maxLength: 15 }, port: { type: 'integer', minimum: 1, maximum: 65535 }, timeoutMs: { type: 'integer', minimum: 500, maximum: 5000 }, secret: { type: 'string', pattern: '^[!-~]{32,128}$' },
      transport: { type: 'string', enum: ['udp', 'tls'] },
      secondary: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['address', 'port'], properties: {
        address: { type: 'string', maxLength: 15 }, port: { type: 'integer', minimum: 1, maximum: 65535 }, serverName: { type: 'string', minLength: 1, maxLength: 253 },
      } }] },
      tls: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['serverName'], properties: {
        serverName: { type: 'string', minLength: 1, maxLength: 253 }, caCert: { type: 'string', minLength: 64, maxLength: 16384 },
        clientCert: { type: 'string', minLength: 64, maxLength: 16384 }, clientKey: { type: 'string', minLength: 64, maxLength: 16384 },
      } }] },
    },
  } } }, request => service.update(request.jwtUser!.tenantId, Number(request.jwtUser!.sub), request.body))
  app.post<{ Body: { username: string; password: string } }>('/test-authentication', {
    preHandler: [...preHandler, async (request): Promise<void> => limiter.check({ action: 'radius_test', ip: request.ip,
      tenant: String(request.jwtUser!.tenantId), identity: request.jwtUser!.sub })], bodyLimit: 2048,
    schema: { response: { 200: { type: 'object', additionalProperties: false, required: ['status', 'checkedAt'],
      properties: { status: { type: 'string', enum: ['accepted', 'rejected', 'unavailable'] }, checkedAt: { type: 'string', format: 'date-time' } } } }, body: {
      type: 'object', additionalProperties: false, required: ['username', 'password'],
      properties: { username: { type: 'string', minLength: 1, maxLength: 253 }, password: { type: 'string', minLength: 1, maxLength: 128 } },
    } },
  }, request => service.test(request.jwtUser!.tenantId, request.body.username, request.body.password))
  app.get('/history', { preHandler, schema: { response: { 200: {
    type: 'object', additionalProperties: false, required: ['entries'], properties: { entries: { type: 'array', maxItems: 90, items: {
      type: 'object', additionalProperties: false, required: ['timestamp', 'source', 'status', 'transport', 'endpoint', 'latencyMs', 'category'], properties: {
        timestamp: { type: 'string', format: 'date-time' }, source: { type: 'string', enum: ['login', 'test'] },
        status: { type: 'string', enum: ['accepted', 'rejected', 'unavailable'] }, transport: { type: 'string', enum: ['udp', 'tls'] },
        endpoint: { type: 'string', enum: ['primary', 'secondary'] }, latencyMs: { type: 'integer', minimum: 0, maximum: 10000 },
        category: { type: ['string', 'null'], enum: ['unavailable', 'security', 'invalid', 'capacity', null] },
      },
    } } },
  } } } }, request => service.history(request.jwtUser!.tenantId))
  app.post<{ Body: { password: string; token: string } }>('/recover', {
    preHandler: [...preHandler, async (request): Promise<void> => limiter.check({ action: 'radius_recovery', ip: request.ip,
      tenant: String(request.jwtUser!.tenantId), identity: request.jwtUser!.sub })], bodyLimit: 2048,
    schema: { response: { 200: publicConfig }, body: { type: 'object', additionalProperties: false, required: ['password', 'token'],
      properties: { password: { type: 'string', minLength: 1, maxLength: 128 }, token: { type: 'string', pattern: '^[0-9]{6}$' } } } },
  }, request => service.recover(request.jwtUser!.tenantId, Number(request.jwtUser!.sub), request.body.password, request.body.token))
  return Promise.resolve()
}
