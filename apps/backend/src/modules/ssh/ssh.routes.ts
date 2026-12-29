import type { FastifyInstance } from 'fastify'
import type { SshGateway } from './ssh.gateway.js'
import type { AgentGateway } from '../agents/agent.gateway.js'
import { env } from '../../config/env.js'
import { getClientIpInfo } from '../../shared/request-ip.js'
import type { GatewayDrainState } from '../../shared/gateway-drain.js'

export function sshRoutes(app: FastifyInstance, gateway: SshGateway, agentGateway: AgentGateway, drainState?: GatewayDrainState): Promise<void> {
  /**
   * GET /ws/ssh/:hostId?token=<accessToken>
   *
   * O token JWT vai na query string porque o browser WebSocket API
   * não suporta headers customizados no upgrade request.
   */
  app.get<{
    Params:      { hostId: string }
    Querystring: { token?: string; cols?: string; rows?: string; jiraGrant?: string }
  }>(
    '/ssh/:hostId',
    { websocket: true },
    (socket, request) => {
      const releaseDrainLease = drainState?.enter()
      if (drainState && !releaseDrainLease) {
        socket.send(JSON.stringify({ type: 'error', message: 'Gateway em drenagem; tente novamente', code: 'GATEWAY_DRAINING' }))
        socket.close(1013)
        return
      }
      socket.once('close', () => releaseDrainLease?.())
      socket.once('error', () => releaseDrainLease?.())
      const hostId = Number(request.params.hostId)
      const token  = request.query.token
      const cols   = Number(request.query.cols)  || 80
      const rows   = Number(request.query.rows)  || 24
      const ipInfo = getClientIpInfo(request, env.TRUST_PROXY)
      const userAgent = request.headers['user-agent']

      if (Number.isNaN(hostId)) {
        socket.send(JSON.stringify({ type: 'error', message: 'hostId inválido' }))
        socket.close(1008)
        return
      }

      gateway.handleConnection(socket, token, hostId, cols, rows, {
        ...(ipInfo.clientIp !== null && { clientIp: ipInfo.clientIp }),
        ...(typeof userAgent === 'string' && { userAgent }),
        ...(request.query.jiraGrant !== undefined && { jiraGrant: request.query.jiraGrant }),
      }).catch((err) => {
        app.log.error(err, 'Unhandled error in SSH gateway')
        socket.close(1011)
      })
    },
  )

  /**
   * GET /ws/agent (Authorization: Bearer <agentToken>)
   * WebSocket endpoint para o agente NodeAccess se registrar.
   */
  app.get<{ Querystring: { token?: string; version?: string; hostname?: string; platform?: string; arch?: string; desktopEditing?: string; tlsMode?: 'verified' | 'insecure' } }>(
    '/agent',
    { websocket: true },
    (socket, request) => {
      const authorization = request.headers.authorization
      const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : (process.env.AGENT_ALLOW_LEGACY_QUERY_TOKEN === 'true' ? request.query.token : undefined)
      if (!token || token.length > 4096) {
        socket.send(JSON.stringify({ type: 'error', message: 'Token obrigatório' }))
        socket.close(1008)
        return
      }
      const ipInfo = getClientIpInfo(request, env.TRUST_PROXY)
      const version  = request.query.version
      agentGateway.handleConnection(socket, token, {
        ...(ipInfo.clientIp !== null && { remoteIp: ipInfo.clientIp }),
        ...(version  !== undefined && { version }),
        ...(request.query.hostname !== undefined && { hostname: request.query.hostname }),
        desktopEditing: request.query.desktopEditing === '1',
        ...(request.query.platform !== undefined && { platform: request.query.platform }),
        ...(request.query.arch     !== undefined && { arch:     request.query.arch }),
        ...(request.protocol === 'https' && { secureTransport: true }),
        ...(request.query.tlsMode  !== undefined && { tlsMode:  request.query.tlsMode }),
      }).catch((err) => {
        app.log.error(err, 'Unhandled error in Agent gateway')
        socket.close(1011)
      })
    },
  )

  return Promise.resolve()
}
