import { describe, expect, it, vi } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { attest, vaultChannel } from './vault-agent-channel.js'
import { viaAgent } from '../../../../extension/src/core/agent-channel.js'

const config = { origin: 'https://vault.example.test', secret: randomBytes(32).toString('hex') }
const agent = { agentId: 4, userId: 32, tenantId: 12 }
const info = { id: 'a'.repeat(32), portalOrigin: config.origin, version: '0.1.2' }
const target = new URL('/api/v1/vault-security/extension/sites/list?q=test', config.origin)
const request = { method: 'POST', headers: { authorization: 'DPoP fixture', dpop: 'signed-proof' }, body: '{"otp":"123456"}' }

describe('vault relay', () => {
  it('authenticates both directions and preserves DPoP nonce challenges without exposing the request to the bridge', async () => {
    const channel = vaultChannel(config, [info.id])
    const route = { origin: config.origin, key: await channel.publicKey(), agentId: agent.agentId }
    const dispatch = vi.fn(() => Promise.resolve({ status: 401, body: '{"code":"EXTENSION_DPOP_NONCE"}', nonce: 'test', challenge: 'DPoP error="use_dpop_nonce"' }))
    const response = await viaAgent(async msg => {
      const { box } = msg as { box: string }
      for (const value of ['fixture', 'signed-proof', 'sites/list', '123456']) expect(JSON.stringify(msg)).not.toContain(value)
      const proof = await attest(config, agent, box)
      await expect(channel.open({ proof, box: box + 'A' }, dispatch)).rejects.toThrow()
      await expect(channel.open({ proof: await attest({ ...config, secret: 'wrong' }, agent, box), box }, dispatch)).rejects.toThrow()
      await expect(channel.open({ proof: await attest(config, { ...agent, agentId: 5 }, box), box }, dispatch)).rejects.toThrow()
      expect(dispatch).not.toHaveBeenCalled()
      return { box: await channel.open({ proof, box }, dispatch) }
    }, info, route, target, request)
    expect(dispatch).toHaveBeenCalledWith(agent, expect.objectContaining({ path: '/sites/list?q=test', authorization: 'DPoP fixture', proof: 'signed-proof', body: request.body }))
    expect(response.status).toBe(401)
    expect(response.headers.get('DPoP-Nonce')).toBe('test')
    expect(response.headers.get('WWW-Authenticate')).toContain('use_dpop_nonce')
  })
  it('uses the same deployment key across API replicas', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vault-channel-'))
    try {
      const keyFile = join(dir, 'key.pem')
      const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
      writeFileSync(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
      const first = vaultChannel({ ...config, keyFile }, [info.id])
      const second = vaultChannel({ ...config, keyFile }, [info.id])
      const route = { origin: config.origin, key: await first.publicKey(), agentId: agent.agentId }
      expect(route.key).not.toHaveProperty('d')
      const reply = await viaAgent(async msg => {
        const { box } = msg as { box: string }
        return { box: await second.open({ proof: await attest(config, agent, box), box }, vi.fn()) }
      }, info, route, new URL(config.origin), {})
      expect(reply.status).toBe(204)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
  it('rejects a false agent, unapproved extension, other origin and unrelated endpoints', async () => {
    const channel = vaultChannel(config, [])
    const route = { origin: config.origin, key: await channel.publicKey(), agentId: agent.agentId }
    const native = vi.fn(() => Promise.resolve({ box: 'not-authenticated' }))
    await expect(viaAgent(native, info, route, new URL('/api/v1/hosts', config.origin), request)).rejects.toThrow()
    await expect(viaAgent(native, info, route, new URL('https://other.test/'), request)).rejects.toThrow()
    expect(native).not.toHaveBeenCalled()
    await expect(viaAgent(native, info, route, target, request)).rejects.toThrow()
    await expect(viaAgent(async msg => {
      const { box } = msg as { box: string }
      return { box: await channel.open({ proof: await attest(config, agent, box), box }, vi.fn()) }
    }, info, route, target, request)).rejects.toThrow('Invalid binding')
  })
})
