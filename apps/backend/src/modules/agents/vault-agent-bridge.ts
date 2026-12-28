import type { WebSocket } from 'ws'
import { z } from 'zod'
import type { VaultAgentIdentity } from '../vault-security/vault-extension.service.js'
import { forwardVault, type ChannelConfig } from '../vault-security/vault-agent-channel.js'

const part = z.object({
  type: z.literal('vault_request'), id: z.string().uuid(), index: z.number().int().min(0).max(5),
  final: z.boolean(), data: z.string().max(192000).regex(/^[A-Za-z0-9._-]+$/),
}).strict()

/** Keep individual control frames below the existing 256 KiB registry budget. */
export function bindVaultBridge(ws: WebSocket, config: ChannelConfig, agent: VaultAgentIdentity, authorized: () => Promise<boolean>): void {
  const partial = new Map<string, { data: string; next: number; until: number }>()
  let pending = 0, count = 0, start = Date.now()
  function respond(id: string, data: string): void {
    if (ws.readyState !== ws.OPEN || ws.bufferedAmount >= 2000000) return
    for (let at = 0; at < Math.max(1, data.length); at += 192000) {
      ws.send(JSON.stringify({ type: 'vault_response', id, index: at / 192000, final: at + 192000 >= data.length, data: data.slice(at, at + 192000) }))
    }
  }
  async function forward(id: string, box: string): Promise<void> {
    pending++
    try {
      if (!await authorized()) throw new Error('Unavailable')
      const response = await forwardVault(config, agent, box)
      respond(id, response)
    } catch { respond(id, '') } finally { pending-- }
  }
  function receive(raw: Buffer, binary: boolean): void {
    if (binary || raw.length > 210000 || !raw.toString('utf8', 0, 40).startsWith('{"type":"vault_request"')) return
    const now = Date.now()
    if (now - start > 60000) { start = now; count = 0 }
    if (++count > 480 || pending >= 6) return
    let value: unknown
    try { value = JSON.parse(raw.toString()) } catch { return }
    const item = part.safeParse(value)
    if (!item.success) return
    const { id, index, data, final } = item.data
    for (const [key, entry] of partial) if (entry.until <= now) partial.delete(key)
    const entry = partial.get(id) ?? { data: '', next: 0, until: now + 5000 }
    if (index !== entry.next || (!index && partial.size >= 6)) return
    entry.data += data
    entry.next++
    if (entry.data.length > 960000) { partial.delete(id); return }
    if (!final) { partial.set(id, entry); return }
    partial.delete(id)
    void forward(id, entry.data)
  }
  ws.on('message', receive)
  ws.once('close', () => { partial.clear(); ws.off('message', receive) })
}

