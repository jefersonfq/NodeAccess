import { connect, checkServerIdentity } from 'node:tls'
import { isIP } from 'node:net'
import { randomBytes, randomInt } from 'node:crypto'
import radius from 'radius'
import { RadiusUdpClient, RadiusUnavailableError, verifyRadiusResponse, type RadiusAuthenticator, type RadiusResult } from './radius-client.js'
import type { RadiusServerConfig } from './radius-config.js'
export interface RadiusAttempt { tenantId: number; transport: 'udp' | 'tls'; endpoint: 'primary' | 'secondary'; status: RadiusResult | 'unavailable'; category: string; durationMs: number }
export class RadiusTlsClient implements RadiusAuthenticator {
  authenticate(config: Readonly<RadiusServerConfig>, username: string, password: string): Promise<RadiusResult> {
    const tls = config.tls
    if (!tls || username.includes('\0') || password.includes('\0') || Buffer.byteLength(username) < 1 || Buffer.byteLength(username) > 253 || Buffer.byteLength(password) < 1 || Buffer.byteLength(password) > 128) return Promise.reject(new RadiusUnavailableError('invalid'))
    return new Promise((resolve, reject) => {
      let socket: ReturnType<typeof connect> | undefined, settled = false, connected = false, buffered = Buffer.alloc(0)
      const finish = (result?: RadiusResult, category: 'unavailable' | 'security' = 'unavailable'): void => {
        if (settled) return
        settled = true; clearTimeout(timer); socket?.destroy()
        if (result) resolve(result); else reject(new RadiusUnavailableError(category))
      }
      const timer = setTimeout(() => finish(undefined, buffered.length ? 'security' : 'unavailable'), config.timeoutMs)
      try {
        const request = radius.encode({ code: 'Access-Request', identifier: randomInt(256), authenticator: randomBytes(16), secret: 'radsec', add_message_authenticator: true, attributes: [['User-Name', username], ['User-Password', password], ['NAS-Identifier', 'nodeaccess']] })
        socket = connect({ host: config.address, port: config.port, minVersion: 'TLSv1.2', rejectUnauthorized: true,
          ...(isIP(tls.serverName) ? {} : { servername: tls.serverName }), ca: tls.caCert, cert: tls.clientCert, key: tls.clientKey,
          checkServerIdentity: (_host, cert) => checkServerIdentity(tls.serverName, cert),
        }, () => { connected = true; if (!settled) socket!.write(request) })
        socket.on('error', (error: NodeJS.ErrnoException) => finish(undefined, (!connected && ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH'].includes(error.code ?? '')) ? 'unavailable' : 'security'))
        socket.on('end', () => finish(undefined, buffered.length ? 'security' : 'unavailable'))
        socket.on('data', (data: Buffer) => {
          if (settled) return
          if (buffered.length + data.length > 4096) { finish(undefined, 'security'); return }
          buffered = Buffer.concat([buffered, data])
          if (buffered.length < 4) return
          const length = buffered.readUInt16BE(2)
          if (length < 20 || length > 4096 || buffered.length > length) { finish(undefined, 'security'); return }
          if (buffered.length === length) finish(verifyRadiusResponse(buffered, request, 'radsec') ?? undefined, 'security')
        })
      } catch { finish(undefined, 'security') }
    })
  }
}
export class RadiusResilientClient implements RadiusAuthenticator {
  private static active = 0
  private static readonly tenants = new Map<number, number>()
  constructor(private readonly observer?: (attempt: RadiusAttempt) => void | Promise<void>, private readonly udp: RadiusAuthenticator = new RadiusUdpClient(), private readonly tls: RadiusAuthenticator = new RadiusTlsClient()) {}
  async authenticate(config: Readonly<RadiusServerConfig>, username: string, password: string): Promise<RadiusResult> {
    const count = RadiusResilientClient.tenants.get(config.tenantId) ?? 0
    if (RadiusResilientClient.active >= 64 || count >= 8) throw new RadiusUnavailableError('capacity')
    RadiusResilientClient.active++; RadiusResilientClient.tenants.set(config.tenantId, count + 1)
    const start = Date.now(), budget = config.timeoutMs
    try {
      for (const endpoint of ['primary', 'secondary'] as const) {
        const remaining = budget - (Date.now() - start)
        if (remaining <= 0) throw new RadiusUnavailableError()
        const timeoutMs = endpoint === 'primary' && config.secondary ? Math.max(1, Math.floor(remaining / 2)) : remaining
        const server = endpoint === 'secondary' ? { ...config, ...config.secondary!, ...(config.tls ? { tls: { ...config.tls, serverName: config.secondary!.serverName! } } : {}), timeoutMs } : { ...config, timeoutMs }
        const began = Date.now(); let status: RadiusAttempt['status'] = 'unavailable', category = 'unavailable'
        try {
          status = await (config.transport === 'tls' ? this.tls : this.udp).authenticate(server, username, password)
          category = 'response'; return status
        } catch (error) {
          category = error instanceof RadiusUnavailableError ? error.category : 'invalid'
          if (endpoint === 'secondary' || !config.secondary || category !== 'unavailable') throw error
        } finally {
          let timer: ReturnType<typeof setTimeout> | undefined
          try { await Promise.race([Promise.resolve(this.observer?.({ tenantId: config.tenantId, transport: config.transport ?? 'udp', endpoint, status, category, durationMs: Date.now() - began })), new Promise<void>(resolve => { timer = setTimeout(resolve, 100); timer.unref() })]) } catch { /* telemetry must not change authentication */ } finally { clearTimeout(timer) }
        }
      }
      throw new RadiusUnavailableError()
    } finally {
      RadiusResilientClient.active--
      const remaining = (RadiusResilientClient.tenants.get(config.tenantId) ?? 1) - 1
      if (remaining) RadiusResilientClient.tenants.set(config.tenantId, remaining)
      else RadiusResilientClient.tenants.delete(config.tenantId)
    }
  }
}
