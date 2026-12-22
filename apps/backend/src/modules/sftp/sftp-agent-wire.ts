import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
const uuid = z.string().uuid()
export const sftpPrincipalSchema = z.object({
  sub: z.string().regex(/^[1-9][0-9]{0,15}$/), tenantId: id,
  role: z.enum(['admin', 'user']), isPlatformAdmin: z.boolean(),
  canManageHosts: z.boolean(), canViewLiveSessions: z.boolean(),
  sessionVersion: z.number().int().nonnegative().optional(), sid: uuid.optional(),
  platformTenantId: id.optional(), actingTenantId: id.optional(), impersonatedByUserId: id.optional(),
}).strict()
export type SftpPrincipal = z.infer<typeof sftpPrincipalSchema>
export const sftpAgentContextSchema = z.object({ principal: sftpPrincipalSchema, hostId: id, hostFingerprint: z.string().regex(/^[a-f0-9]{64}$/) }).strict()
export type SftpAgentContext = z.infer<typeof sftpAgentContextSchema>
export const sftpAgentOfferSchema = z.object({
  agentId: id, generation: uuid, source: z.enum(['user', 'tenant', 'private_access']),
  isDefault: z.boolean(), priority: z.number().int().min(1).max(1000), connectedAt: z.number().int().nonnegative(),
  expiresAt: z.number().int().positive(),
}).strict()
export type SftpAgentOffer = z.infer<typeof sftpAgentOfferSchema>
const frame = z.discriminatedUnion('type', [
  z.object({ type: z.literal('data'), sequence: z.number().int().nonnegative(), data: z.string().max(87384) }).strict(),
  z.object({ type: z.literal('ack'), sequence: z.number().int().nonnegative() }).strict(),
  z.object({ type: z.literal('close') }).strict(),
])
const base = { from: uuid, to: z.union([uuid, z.literal('*')]), id: uuid, sentAt: z.number().int().positive() }
export const sftpAgentMessageSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('discover'), context: sftpAgentContextSchema }).strict(),
  z.object({ ...base, type: z.literal('offer'), offer: sftpAgentOfferSchema }).strict(),
  z.object({ ...base, type: z.literal('open'), offer: sftpAgentOfferSchema }).strict(),
  z.object({ ...base, type: z.literal('ready') }).strict(),
  z.object({ ...base, type: z.literal('frame'), frame }).strict(),
  z.object({ ...base, type: z.literal('ping') }).strict(),
  z.object({ ...base, type: z.literal('pong') }).strict(),
  z.object({ ...base, type: z.literal('close') }).strict(),
])
export type SftpAgentMessage = z.infer<typeof sftpAgentMessageSchema>
export const SFTP_AGENT_CHANNEL = 'nodeaccess:sftp-agent:v1:'
const MAX_WIRE_BYTES = 96 * 1024

/** Redis is a delivery mechanism, not an authority to impersonate an application user. */
export class SftpAgentCodec {
  private readonly key: Buffer
  constructor(secret: string) {
    this.key = createHmac('sha256', secret).update('nodeaccess/sftp-agent/v1').digest()
  }
  encode(message: SftpAgentMessage): string {
    const body = JSON.stringify(message)
    const mac = createHmac('sha256', this.key).update(body).digest('hex')
    const wire = JSON.stringify({ body, mac })
    if (Buffer.byteLength(wire) > MAX_WIRE_BYTES) throw new Error('SFTP_TRANSPORT_CAPACITY')
    return wire
  }
  decode(raw: string, channel: string, recipient: string, now = Date.now()): SftpAgentMessage | null {
    if (Buffer.byteLength(raw) > MAX_WIRE_BYTES) return null
    try {
      const value = JSON.parse(raw) as { body?: unknown; mac?: unknown }
      if (typeof value.body !== 'string' || typeof value.mac !== 'string' || !/^[a-f0-9]{64}$/.test(value.mac)) return null
      const mac = createHmac('sha256', this.key).update(value.body).digest()
      if (!timingSafeEqual(mac, Buffer.from(value.mac, 'hex'))) return null
      const result = sftpAgentMessageSchema.safeParse(JSON.parse(value.body))
      if (!result.success) return null
      const message = result.data
      if (Math.abs(now - message.sentAt) > 30_000 || message.from === recipient) return null
      if (message.type === 'discover') return message.to === '*' && channel === SFTP_AGENT_CHANNEL + 'discover' ? message : null
      return message.to === recipient && channel === SFTP_AGENT_CHANNEL + recipient ? message : null
    } catch { return null }
  }
}
