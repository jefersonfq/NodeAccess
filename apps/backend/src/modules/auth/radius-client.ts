import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { createSocket } from 'node:dgram'
import radius from 'radius'
import type { RadiusServerConfig } from './radius-config.js'
import { radiusUdpLabAllowed } from './radius-transport-policy.js'

export type RadiusResult = 'accept' | 'reject' | 'challenge'
export interface RadiusAuthenticator {
  authenticate(config: Readonly<RadiusServerConfig>, username: string, password: string): Promise<RadiusResult>
}
export class RadiusUnavailableError extends Error {
  constructor(readonly category: 'unavailable' | 'security' | 'invalid' | 'capacity' = 'unavailable') { super('RADIUS_UNAVAILABLE'); this.name = 'RadiusUnavailableError' }
}

/** Strict direct-server PAP profile. Never use the codec's UTF-8 digest comparisons. */
export function verifyRadiusResponse(packet: Buffer, request: Buffer, secret: string): RadiusResult | null {
  if (request.length < 20 || packet.length < 20 || packet.length > 4096 || packet.readUInt16BE(2) !== packet.length
    || packet[1] !== request[1] || ![2, 3, 11].includes(packet[0]!)) return null
  let offset = 20, messageAuthenticator = -1
  while (offset < packet.length) {
    if (offset + 2 > packet.length) return null
    const type = packet[offset], length = packet[offset + 1]!
    if (length < 2 || offset + length > packet.length || type === 33) return null
    if (type === 80) {
      if (messageAuthenticator !== -1 || length !== 18) return null
      messageAuthenticator = offset + 2
    }
    offset += length
  }
  if (messageAuthenticator === -1) return null
  const response = Buffer.from(packet)
  request.copy(response, 4, 4, 20)
  const responseDigest = createHash('md5').update(response).update(secret, 'utf8').digest()
  if (!timingSafeEqual(responseDigest, packet.subarray(4, 20))) return null
  response.fill(0, messageAuthenticator, messageAuthenticator + 16)
  const messageDigest = createHmac('md5', secret).update(response).digest()
  if (!timingSafeEqual(messageDigest, packet.subarray(messageAuthenticator, messageAuthenticator + 16))) return null
  return packet[0] === 2 ? 'accept' : packet[0] === 3 ? 'reject' : 'challenge'
}

export class RadiusUdpClient implements RadiusAuthenticator {
  private active = 0
  private readonly tenants = new Map<number, number>()

  async authenticate(config: Readonly<RadiusServerConfig>, username: string, password: string): Promise<RadiusResult> {
    // Check before encoding credentials or creating a socket, including direct callers.
    if (!radiusUdpLabAllowed(config)) throw new RadiusUnavailableError('invalid')
    const count = this.tenants.get(config.tenantId) ?? 0
    if (this.active >= 64 || count >= 8 || username.includes('\0') || password.includes('\0') || Buffer.byteLength(username) < 1 || Buffer.byteLength(username) > 253
      || Buffer.byteLength(password) < 1 || Buffer.byteLength(password) > 128) throw new RadiusUnavailableError('invalid')
    this.active++
    this.tenants.set(config.tenantId, count + 1)
    try {
      const request = radius.encode({ code: 'Access-Request', identifier: randomInt(256), authenticator: randomBytes(16),
        secret: config.secret, add_message_authenticator: true,
        attributes: [['User-Name', username], ['User-Password', password], ['NAS-Identifier', 'nodeaccess']] })
      return await this.exchange(config, request)
    } catch (error) { throw error instanceof RadiusUnavailableError ? error : new RadiusUnavailableError('invalid') }
    finally {
      this.active--
      const remaining = (this.tenants.get(config.tenantId) ?? 1) - 1
      if (remaining) this.tenants.set(config.tenantId, remaining)
      else this.tenants.delete(config.tenantId)
    }
  }

  private exchange(config: Readonly<RadiusServerConfig>, request: Buffer): Promise<RadiusResult> {
    return new Promise((resolve, reject) => {
      const socket = createSocket('udp4')
      let settled = false
      const finish = (result: RadiusResult | null, category: 'unavailable' | 'security' = 'unavailable'): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        socket.removeAllListeners('message')
        try { socket.close() } catch { /* socket failed before binding */ }
        if (result) resolve(result)
        else reject(new RadiusUnavailableError(category))
      }
      const timer = setTimeout(() => { finish(null) }, config.timeoutMs)
      socket.once('error', () => { finish(null) })
      // Connected UDP filters endpoint; the first malformed datagram fails closed, bounding CPU.
      socket.once('message', (packet, peer) => {
        if (peer.address !== config.address || peer.port !== config.port) { finish(null); return }
        finish(verifyRadiusResponse(packet, request, config.secret), 'security')
      })
      try {
        socket.connect(config.port, config.address, () => {
          if (!settled) socket.send(request, error => { if (error) finish(null) })
        })
      } catch { finish(null) }
    })
  }
}
