import type { FastifyRequest, FastifyReply } from 'fastify'
import type { TunnelService } from './tunnel.service.js'
import type { JwtPayload } from '../../shared/guards.js'
import { isLoginSessionId, loginSessionRef } from '../auth/login-session.registry.js'

type AuthReq = FastifyRequest & { user: JwtPayload }
const principal = (req: FastifyRequest): JwtPayload => (req as AuthReq).user

export class TunnelController {
  constructor(private readonly service: TunnelService) {}

  async list(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { sub, tenantId } = principal(req)
    const tunnels = await this.service.listAcrossRuntimes(Number(sub), tenantId)
    return reply.send(tunnels)
  }

  async create(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { sub, tenantId, role, sid } = principal(req)
    const { hostId, localPort, remoteHost, remotePort, bindAddress, description, portForwardingId } = req.body as {
      hostId: number; localPort: number; remoteHost: string; remotePort: number; bindAddress?: string; description?: string; portForwardingId?: number
    }
    const tunnel = await this.service.create(Number(sub), tenantId, role, hostId, localPort, remoteHost, remotePort, {
      ...(portForwardingId !== undefined && { manualForwardingId: portForwardingId }),
      ...(bindAddress !== undefined && { bindAddress }),
      ...(description !== undefined && { description }),
      // NA-0226: a manual tunnel closes when the login session that opened it is disconnected.
      ...(isLoginSessionId(sid) && { loginSessionRef: loginSessionRef(sid) }),
    })
    return reply.status(201).send(tunnel)
  }

  async test(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { sub, tenantId, role } = principal(req)
    const { hostId, remoteHost, remotePort } = req.body as {
      hostId: number; remoteHost: string; remotePort: number
    }
    const result = await this.service.testTarget(Number(sub), tenantId, role, hostId, remoteHost, remotePort)
    return reply.send(result)
  }

  async publishLocal(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { sub, tenantId } = principal(req)
    const { id } = req.params as { id: string }
    const { agentId, port } = req.body as { agentId: number; port: number }
    return reply.send(await this.service.publishOnPersonalAgent(id, Number(sub), tenantId, agentId, port))
  }

  async unpublishLocal(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { sub, tenantId } = principal(req)
    const { id } = req.params as { id: string }
    return reply.send(await this.service.unpublishOnPersonalAgent(id, Number(sub), tenantId))
  }

  async close(req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { sub, tenantId } = principal(req)
    const { id }  = req.params as { id: string }
    await this.service.closeAcrossRuntimes(id, Number(sub), tenantId)
    return reply.status(204).send()
  }
}
