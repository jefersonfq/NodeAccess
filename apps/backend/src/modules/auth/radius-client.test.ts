import { createHash, createHmac } from 'node:crypto'
import { createSocket } from 'node:dgram'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RadiusUdpClient, RadiusUnavailableError, verifyRadiusResponse } from './radius-client.js'

const secret = 'synthetic-radius-secret-at-least-32-bytes'
const request = Buffer.concat([Buffer.from([1, 17, 0, 20]), Buffer.alloc(16, 9)])
// Independent fixture signer; real FreeRADIUS separately validates interoperability.
function signResponse(packet: Buffer, req = request): Buffer {
  req.copy(packet, 4, 4, 20)
  createHash('md5').update(packet).update(secret).digest().copy(packet, 4)
  return packet
}
function response(req = request, code = 2, attrs = Buffer.from([80, 18, ...Array<number>(16).fill(0)])): Buffer {
  const result = Buffer.concat([Buffer.from([code, req[1]!, 0, 0]), req.subarray(4, 20), attrs])
  result.writeUInt16BE(result.length, 2)
  if (attrs[0] === 80 && attrs[1] === 18) createHmac('md5', secret).update(result).digest().copy(result, 22)
  return signResponse(result, req)
}

describe('RADIUS strict binary response profile', () => {
  it.each([[2, 'accept'], [3, 'reject'], [11, 'challenge']] as const)('authenticates code %s without modifying buffers', (code, result) => {
    const packet = response(request, code), original = Buffer.from(packet)
    expect(verifyRadiusResponse(packet, request, secret)).toBe(result)
    expect(packet).toEqual(original)
  })
  it('requires both response and message authenticators and the correct shared secret', () => {
    const packet = response(), badRa = Buffer.from(packet), badMa = Buffer.from(packet)
    badRa[4] = badRa[4]! ^ 1
    badMa[22] = badMa[22]! ^ 1
    signResponse(badMa) // Correct RA with wrong MA must still fail.
    for (const invalid of [badRa, badMa]) expect(verifyRadiusResponse(invalid, request, secret)).toBeNull()
    expect(verifyRadiusResponse(packet, request, 'wrong-secret')).toBeNull()
  })
  it('rejects framing, ID, code, duplicate/missing MA and unsolicited Proxy-State', () => {
    const valid = response(), id = response(), code = response(), shortMa = response()
    id[1] = 18; code[0] = 4; shortMa[21] = 17
    const attrs = Buffer.from([80, 18, ...Array<number>(16).fill(0)])
    for (const invalid of [
      valid.subarray(0, 19), valid.subarray(0, -1), Buffer.concat([valid, Buffer.from([0])]),
      id, code, shortMa, response(request, 2, Buffer.alloc(0)),
      response(request, 2, Buffer.concat([attrs, attrs])),
      response(request, 2, Buffer.concat([attrs, Buffer.from([33, 3, 0])])),
      response(request, 2, Buffer.concat([attrs, Buffer.from([18, 0])])),
      response(request, 2, Buffer.concat([attrs, Buffer.from([18])])),
      Buffer.alloc(4097),
    ]) expect(verifyRadiusResponse(invalid, request, secret)).toBeNull()
  })
})

const sockets: ReturnType<typeof createSocket>[] = []
afterEach(() => { vi.unstubAllEnvs(); for (const socket of sockets.splice(0)) { try { socket.close() } catch { /* already closed */ } } })
async function server(): Promise<ReturnType<typeof createSocket>> {
  const socket = createSocket('udp4'); sockets.push(socket)
  await new Promise<void>(resolve => socket.bind(0, '127.0.0.1', resolve))
  return socket
}
function configuration(port: number): { tenantId: number; address: string; port: number; secret: string; timeoutMs: number } {
  vi.stubEnv('NODE_ENV', 'test')
  vi.stubEnv('AUTH_RADIUS_UDP_LAB', 'true')
  vi.stubEnv('AUTH_RADIUS_UDP_LAB_ENDPOINTS', JSON.stringify([{ address: '127.0.0.1', port }]))
  return { tenantId: 1, address: '127.0.0.1', port, secret, timeoutMs: 500 }
}
describe('RADIUS bounded UDP transport', () => {
  it.each(['production', 'development'])('refuses UDP before any datagram in %s despite laboratory flags', async mode => {
    const peer = await server(), config = configuration(peer.address().port)
    const received = vi.fn(); peer.on('message', received)
    vi.stubEnv('NODE_ENV', mode)
    await expect(new RadiusUdpClient().authenticate(config, 'user@example.test', 'password')).rejects.toMatchObject({ category: 'invalid' })
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(received).not.toHaveBeenCalled()
  })
  it('uses random IDs/authenticators, PAP, NAS identity and MA; accepts a signed response', async () => {
    const peer = await server(), client = new RadiusUdpClient(), requests: Buffer[] = []
    peer.on('message', (packet, remote) => { requests.push(packet); peer.send(response(packet), remote.port, remote.address) })
    const config = configuration(peer.address().port)
    await expect(client.authenticate(config, 'user@example.test', 'synthetic-password')).resolves.toBe('accept')
    await expect(client.authenticate(config, 'user@example.test', 'synthetic-password')).resolves.toBe('accept')
    expect(requests[0]!.subarray(4, 20)).not.toEqual(requests[1]!.subarray(4, 20))
    expect(requests[0]!.includes(Buffer.from('synthetic-password'))).toBe(false)
    expect(requests[0]!.includes(Buffer.from('nodeaccess'))).toBe(true)
    let offset = 20, ma = -1
    while (offset < requests[0]!.length) { if (requests[0]![offset] === 80) ma = offset + 2; offset += requests[0]![offset + 1]! }
    expect(ma).toBeGreaterThan(20)
    const raw = Buffer.from(requests[0]!); raw.fill(0, ma, ma + 16)
    expect(createHmac('md5', secret).update(raw).digest()).toEqual(requests[0]!.subarray(ma, ma + 16))
  })
  it('ignores packets from another endpoint even with correct signatures', async () => {
    const peer = await server(), impostor = await server(), client = new RadiusUdpClient()
    peer.once('message', (packet, remote) => {
      impostor.send(response(packet, 2), remote.port, remote.address)
      setTimeout(() => { peer.send(response(packet, 3), remote.port, remote.address) }, 20)
    })
    await expect(client.authenticate(configuration(peer.address().port), 'user@example.test', 'password')).resolves.toBe('reject')
  })
  it('fails closed on corrupt response, timeout and oversized UTF-8 credentials', async () => {
    const peer = await server(), client = new RadiusUdpClient(), config = configuration(peer.address().port)
    peer.once('message', (packet, remote) => { const corrupt = response(packet); corrupt[4] = corrupt[4]! ^ 1; peer.send(corrupt, remote.port, remote.address) })
    await expect(client.authenticate(config, 'user@example.test', 'password')).rejects.toBeInstanceOf(RadiusUnavailableError)
    await expect(client.authenticate(config, 'user@example.test', 'password')).rejects.toBeInstanceOf(RadiusUnavailableError)
    await expect(client.authenticate(config, 'user@example.test', 'é'.repeat(65))).rejects.toBeInstanceOf(RadiusUnavailableError)
    await expect(client.authenticate(config, 'u'.repeat(254), 'password')).rejects.toBeInstanceOf(RadiusUnavailableError)
    for (const password of ['\0', 'password\0']) await expect(client.authenticate(config, 'user@example.test', password)).rejects.toBeInstanceOf(RadiusUnavailableError)
    await expect(client.authenticate(config, 'user\0@example.test', 'password')).rejects.toBeInstanceOf(RadiusUnavailableError)
  })
  it('caps concurrent attempts per tenant and releases slots after timeout', async () => {
    const peer = await server(), client = new RadiusUdpClient(), config = configuration(peer.address().port)
    const pending = Array.from({ length: 8 }, () => client.authenticate(config, 'user@example.test', 'password').catch(error => error as Error))
    await expect(client.authenticate(config, 'user@example.test', 'password')).rejects.toBeInstanceOf(RadiusUnavailableError)
    await Promise.all(pending)
    peer.once('message', (packet, remote) => { peer.send(response(packet), remote.port, remote.address) })
    await expect(client.authenticate(config, 'user@example.test', 'password')).resolves.toBe('accept')
  })
})
