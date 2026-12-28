import { readFileSync } from 'node:fs'
import { createPrivateKey, createPublicKey, createHash, createHmac } from 'node:crypto'
import { type JWK, CompactEncrypt, base64url, compactDecrypt, exportJWK, generateKeyPair, jwtVerify, SignJWT } from 'jose'
import { z } from 'zod'
import type { VaultAgentIdentity } from './vault-extension.service.js'

const identity = z.object({ agentId: z.number().int().positive(), tenantId: z.number().int().positive(), userId: z.number().int().positive() }).strict()
const digest = (box: string): string => createHash('sha256').update(box).digest('base64url')
const key = (secret: string): Buffer => createHmac('sha256', secret).update('nodeaccess/vault-agent/attestation/v1').digest()
const prefix = '/api/v1/vault-security/extension'
const envelope = z.object({
  origin: z.string().max(512), extensionId: z.string().regex(/^[a-p]{32}$/),
  agentId: z.number().int().positive(), responseKey: z.string().regex(/^[\w-]{43}$/),
  method: z.enum(['GET', 'POST']), path: z.string().max(4096).regex(/^\/[a-z-]+(?:\/[a-z-]+)*(?:\?[^#\r\n]*)?$/),
  version: z.string().max(30), proof: z.string().max(8192), authorization: z.string().max(128),
  body: z.string().max(524288),
}).strict()
export type VaultFrame = z.infer<typeof envelope>
export interface ChannelConfig { origin: string; secret: string; keyFile?: string }
export async function attest(config: ChannelConfig, agent: VaultAgentIdentity, box: string): Promise<string> {
  return new SignJWT({ agent, hash: digest(box) }).setProtectedHeader({ alg: 'HS256', typ: 'vault-agent+jwt' })
    .setAudience(config.origin).setIssuedAt().setExpirationTime('20s').sign(key(config.secret))
}
export async function forwardVault(config: ChannelConfig, agent: VaultAgentIdentity, box: string): Promise<string> {
  const proof = await attest(config, agent, box)
  const response = await fetch(config.origin + prefix + '/agent-relay', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(16000),
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ proof, box }),
  })
  if (!response.ok) throw new Error('Relay unavailable')
  return z.string().max(960000).parse(await response.json())
}

/** No untrusted route, body or authorization header reaches an HTTP client on the agent.
 * An API restart rotates the public encryption key. Only an explicit reconnect can refresh it. */
interface VaultChannel {
  publicKey: () => Promise<JWK>
  open: (input: unknown, dispatch: (agent: VaultAgentIdentity, frame: VaultFrame) => Promise<unknown>) => Promise<string>
}
export function vaultChannel(config: ChannelConfig, ids: readonly string[]): VaultChannel {
  const privateKey = config.keyFile ? createPrivateKey(readFileSync(config.keyFile)) : null
  if (privateKey && privateKey.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error('Expected a dedicated P-256 key')
  const pair = privateKey ? { privateKey, publicKey: createPublicKey(privateKey) } : generateKeyPair('ECDH-ES', { crv: 'P-256', extractable: true })
  return {
    publicKey: async (): Promise<JWK> => exportJWK((await pair).publicKey),
    async open(input: unknown, dispatch: (agent: VaultAgentIdentity, frame: VaultFrame) => Promise<unknown>): Promise<string> {
      const { proof, box } = z.object({ proof: z.string().max(2048), box: z.string().max(960000) }).strict().parse(input)
      const { payload } = await jwtVerify(proof, key(config.secret), { algorithms: ['HS256'], typ: 'vault-agent+jwt', audience: config.origin, maxTokenAge: '20s', requiredClaims: ['exp'] })
      const agent = identity.parse(payload.agent)
      if (payload.hash !== digest(box)) throw new Error('Invalid envelope')
      const { plaintext } = await compactDecrypt(box, (await pair).privateKey, { keyManagementAlgorithms: ['ECDH-ES'], contentEncryptionAlgorithms: ['A256GCM'] })
      const frame = envelope.parse(JSON.parse(new TextDecoder().decode(plaintext)))
      if (frame.origin !== config.origin || frame.agentId !== agent.agentId || !ids.includes(frame.extensionId)) throw new Error('Invalid binding')
      const result = frame.path === '/probe' ? { agentId: agent.agentId } : await dispatch(agent, frame)
      return new CompactEncrypt(new TextEncoder().encode(JSON.stringify(result))).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' }).encrypt(base64url.decode(frame.responseKey))
    },
  }
}

