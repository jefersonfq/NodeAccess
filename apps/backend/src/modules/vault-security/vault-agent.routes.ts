import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import { AppError } from '../../shared/errors.js'
import { vaultChannel, type ChannelConfig, type VaultFrame } from './vault-agent-channel.js'
import { vaultExtensionRoutes } from './vault-extension.routes.js'
import type { VaultAgentIdentity, VaultExtensionService } from './vault-extension.service.js'
import type { VaultService } from './vault.service.js'

/** This router has no network listener or portal routes. The caller supplies only encrypted extension requests. */
interface AgentReply { status: number; body: string; nonce: string; challenge: string }
interface Dispatcher {
  close: () => Promise<void>
  dispatch: (agent: VaultAgentIdentity, frame: VaultFrame) => Promise<AgentReply>
}
export function createVaultDispatcher(vault: VaultService, service: VaultExtensionService): Dispatcher {
  const router = Fastify({ trustProxy: true, logger: false })
  const agents = new WeakMap<FastifyRequest, VaultAgentIdentity>()
  router.addHook('onRequest', (req, _reply, done) => {
    agents.set(req, {
      agentId: Number(req.headers['x-agent-id']), tenantId: Number(req.headers['x-agent-tenant']), userId: Number(req.headers['x-agent-user']),
    })
    done()
  })
  router.setErrorHandler((error, _req, reply) => {
    const known = error instanceof AppError
    return reply.code(known ? error.statusCode : 400).send({ code: known ? error.code : 'VAULT_INPUT_INVALID' })
  })
  void router.register(async r => vaultExtensionRoutes(r, vault, service, undefined, agents), { prefix: '/api/v1/vault-security' })
  return {
    close: async (): Promise<void> => router.close(),
    async dispatch(agent: VaultAgentIdentity, frame: VaultFrame): Promise<AgentReply> {
      const res = await router.inject({
        method: frame.method, url: '/api/v1/vault-security/extension' + frame.path,
        headers: {
          'x-agent-id': String(agent.agentId), 'x-agent-tenant': String(agent.tenantId), 'x-agent-user': String(agent.userId),
          host: new URL(frame.origin).host, 'x-forwarded-proto': 'https', origin: 'chrome-extension://' + frame.extensionId,
          'x-extension-version': frame.version, dpop: frame.proof, authorization: frame.authorization,
          ...(frame.body && { 'content-type': 'application/json' }),
        }, ...(frame.body && { payload: frame.body }),
      })
      return { status: res.statusCode, body: res.body, nonce: String(res.headers['dpop-nonce'] ?? ''), challenge: String(res.headers['www-authenticate'] ?? '') }
    },
  }
}

export function registerVaultAgent(app: FastifyInstance, vault: VaultService, service: VaultExtensionService, config: ChannelConfig, ids: string[]): void {
  const channel = vaultChannel(config, ids)
  const router = createVaultDispatcher(vault, service)
  app.addHook('onClose', router.close)
  app.get('/agent-key', async (req, reply) => {
    if (req.protocol !== 'https') return reply.code(403).send()
    reply.header('cache-control', 'no-store')
    return channel.publicKey()
  })
  app.post('/agent-relay', { bodyLimit: 980000 }, async (req, reply) => {
    reply.header('cache-control', 'no-store')
    if (req.protocol !== 'https') return reply.code(403).send()
    try { return reply.type('application/json').send(JSON.stringify(await channel.open(req.body, router.dispatch))) }
    catch { return reply.code(403).send({ code: 'EXTENSION_AGENT_UNAVAILABLE' }) }
  })
}

