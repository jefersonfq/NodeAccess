import { CompactEncrypt, base64url, compactDecrypt, importJWK, type JWK } from 'jose'
import { z } from 'zod'
import type { ExtensionInfo } from './ports'

const prefix = '/api/v1/vault-security/extension'
export const publicKey = z.object({ kty: z.literal('EC'), crv: z.literal('P-256'), x: z.string().length(43), y: z.string().length(43) })
export interface AgentRoute { origin: string; agentId: number; key: JWK }
export type Native = (message: object) => Promise<unknown>
const response = z.object({ status: z.number().int().min(200).max(599), body: z.string(), nonce: z.string(), challenge: z.string() })

/** The public encryption key comes only from the configured HTTPS portal. The agent sees neither credentials nor responses. */
export async function viaAgent(native: Native, info: ExtensionInfo, route: AgentRoute, target: URL, init: RequestInit): Promise<Response> {
  if (route.origin !== info.portalOrigin || target.origin !== route.origin || target.username || target.password || target.hash) throw new Error('Origin mismatch')
  const probe = target.pathname === '/'
  if (!probe && !target.pathname.startsWith(prefix + '/')) throw new Error('Invalid endpoint')
  const headers = new Headers(init.headers)
  const secret = crypto.getRandomValues(new Uint8Array(32))
  const frame = {
    origin: route.origin, agentId: route.agentId, extensionId: info.id, version: info.version,
    method: init.method ?? 'GET', path: probe ? '/probe' : target.pathname.slice(prefix.length) + target.search,
    authorization: headers.get('authorization') ?? '', proof: headers.get('dpop') ?? '', body: init.body ?? '',
    responseKey: base64url.encode(secret),
  }
  const key = await importJWK(publicKey.parse(route.key), 'ECDH-ES')
  const box = await new CompactEncrypt(new TextEncoder().encode(JSON.stringify(frame))).setProtectedHeader({ alg: 'ECDH-ES', enc: 'A256GCM' }).encrypt(key)
  if (box.length > 960000) throw new Error('Request too large')
  const reply = z.object({ box: z.string().min(1).max(960000) }).parse(await native({ type: 'relay', origin: route.origin, agentId: route.agentId, box }))
  const { plaintext } = await compactDecrypt(reply.box, secret, { keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'] })
  const value: unknown = JSON.parse(new TextDecoder().decode(plaintext))
  if (probe) {
    if (z.object({ agentId: z.number() }).parse(value).agentId !== route.agentId) throw new Error('Agent mismatch')
    return new Response(null, { status: 204 })
  }
  const result = response.parse(value)
  return new Response(result.body, { status: result.status, headers: { 'Content-Type': 'application/json', 'DPoP-Nonce': result.nonce, 'WWW-Authenticate': result.challenge } })
}

