import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs'
import { X509Certificate, createPrivateKey } from 'node:crypto'
import { isIPv4 } from 'node:net'

export interface RadiusServerConfig {
  readonly transport?: 'udp' | 'tls'
  readonly tls?: { readonly serverName: string; readonly caCert: string; readonly clientCert: string; readonly clientKey: string }
  readonly secondary?: { readonly address: string; readonly port: number; readonly serverName?: string }
  readonly tenantId: number
  readonly address: string
  readonly port: number
  readonly secret: string
  readonly timeoutMs: number
}

export interface RadiusConfigurationSource {
  has(tenantId: number): boolean | Promise<boolean>
  get(tenantId: number): Readonly<RadiusServerConfig> | undefined | Promise<Readonly<RadiusServerConfig> | undefined>
}
const MAX_BYTES = 65_536
const ALLOWED_KEYS = new Set(['tenantId', 'address', 'port', 'secret', 'timeoutMs', 'transport', 'tls', 'secondary'])
const invalid = (): Error => new Error('RADIUS_CONFIGURATION_INVALID')

function isPrivateAddress(address: string): boolean {
  if (!isIPv4(address)) return false
  const [first, second] = address.split('.').map(Number)
  return first === 127 || first === 10 || (first === 172 && second! >= 16 && second! <= 31)
    || (first === 192 && second === 168)
}

function parseEntry(input: unknown): Readonly<RadiusServerConfig> {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(key => !ALLOWED_KEYS.has(key))
    || ['tenantId', 'address', 'port'].some(key => !Object.prototype.hasOwnProperty.call(input, key))) throw invalid()
  const value = input as Record<string, unknown>
  if (value.transport !== undefined && value.transport !== 'udp' && value.transport !== 'tls') throw invalid()
  const tls = value.tls as RadiusServerConfig['tls']
  const secondary = value.secondary as RadiusServerConfig['secondary']
  const name = (v: unknown): v is string => typeof v === 'string' && v.length <= 253 && /^[a-zA-Z0-9.-]+$/.test(v)
  if (value.transport === 'tls') {
    if (!tls || typeof tls !== 'object' || Array.isArray(tls) || Object.keys(tls).some(k => !['serverName', 'caCert', 'clientCert', 'clientKey'].includes(k)) || !name(tls.serverName) || [tls.caCert, tls.clientCert, tls.clientKey].some(v => typeof v !== 'string' || v.length < 64 || v.length > 16384)) throw invalid()
    try {
      const cert = new X509Certificate(tls.clientCert)
      new X509Certificate(tls.caCert)
      if (!cert.checkPrivateKey(createPrivateKey(tls.clientKey))) throw invalid()
    } catch { throw invalid() }
  } else if (tls !== undefined) throw invalid()
  if (value.secondary !== undefined && (!secondary || typeof secondary !== 'object' || Array.isArray(secondary))) throw invalid()
  if (secondary && ((secondary.address === value.address && secondary.port === value.port) || Object.keys(secondary).some(k => !['address', 'port', 'serverName'].includes(k)) || !isPrivateAddress(secondary.address) || !Number.isInteger(secondary.port) || secondary.port < 1 || secondary.port > 65535 || (value.transport === 'tls' && !name(secondary.serverName)))) throw invalid()
  const timeoutMs = value.timeoutMs === undefined ? 3_000 : value.timeoutMs
  if (typeof value.tenantId !== 'number' || !Number.isSafeInteger(value.tenantId) || value.tenantId < 1
    || typeof value.address !== 'string' || !isPrivateAddress(value.address)
    || typeof value.port !== 'number' || !Number.isInteger(value.port) || value.port < 1 || value.port > 65_535
    || (value.transport !== 'tls' && (typeof value.secret !== 'string' || !/^[\x21-\x7e]{32,128}$/.test(value.secret)))
    || typeof timeoutMs !== 'number' || !Number.isInteger(timeoutMs) || timeoutMs < 500 || timeoutMs > 5_000) throw invalid()
  return Object.freeze({ tenantId: value.tenantId, address: value.address, port: value.port, secret: value.transport === 'tls' ? 'radsec' : value.secret as string, timeoutMs, ...(value.transport ? { transport: value.transport } : {}), ...(tls ? { tls: Object.freeze({ ...tls }) } : {}), ...(secondary ? { secondary: Object.freeze({ ...secondary }) } : {}) })
}

/** Server-managed pilot configuration. Invalid configuration must never enable local fallback. */
export class RadiusConfiguration {
  private constructor(private readonly servers: ReadonlyMap<number, Readonly<RadiusServerConfig>>) {}

  static fromEntries(input: unknown): RadiusConfiguration {
    if (!Array.isArray(input) || input.length > 256) throw invalid()
    const servers = new Map<number, Readonly<RadiusServerConfig>>()
    for (const entry of input) {
      const server = parseEntry(entry)
      if (servers.has(server.tenantId)) throw invalid()
      servers.set(server.tenantId, server)
    }
    if (Buffer.byteLength(JSON.stringify([...servers.values()]), 'utf8') > MAX_BYTES) throw invalid()
    return new RadiusConfiguration(servers)
  }

  static fromFile(filename?: string): RadiusConfiguration {
    if (filename === undefined) return RadiusConfiguration.fromEntries([])
    let fd: number | undefined
    try {
      if (!filename || filename.includes('\0')) throw invalid()
      // NONBLOCK prevents opening a FIFO from hanging before its fstat rejection.
      fd = openSync(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      const before = fstatSync(fd)
      const uid = process.geteuid?.()
      if (!before.isFile() || (before.mode & 0o077) !== 0 || (before.uid !== 0 && before.uid !== uid)
        || before.size < 1 || before.size > MAX_BYTES) throw invalid()
      const bytes = Buffer.alloc(MAX_BYTES + 1)
      let length = 0
      for (;;) {
        const count = readSync(fd, bytes, length, bytes.length - length, null)
        if (!count) break
        length += count
        if (length > MAX_BYTES) throw invalid()
      }
      const after = fstatSync(fd)
      if (length !== before.size || after.size !== before.size || after.mtimeMs !== before.mtimeMs
        || after.ctimeMs !== before.ctimeMs || after.mode !== before.mode || after.uid !== before.uid) throw invalid()
      const parsed: unknown = JSON.parse(bytes.subarray(0, length).toString('utf8'))
      return RadiusConfiguration.fromEntries(parsed)
    } catch {
      // Never include the filename, parser diagnostics, configuration or secret.
      throw invalid()
    } finally {
      if (fd !== undefined) closeSync(fd)
    }
  }

  has(tenantId: number): boolean { return this.servers.has(tenantId) }
  get(tenantId: number): Readonly<RadiusServerConfig> | undefined { return this.servers.get(tenantId) }
}
