import { spawnSync } from 'node:child_process'
import { createServer, type TLSSocket } from 'node:tls'
import { createHash, createHmac } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest'
import { RadiusTlsClient, RadiusResilientClient } from './radius-resilient-client.js'
import { RadiusConfiguration } from './radius-config.js'
import type { RadiusServerConfig } from './radius-config.js'
let directory: string, tls: NonNullable<RadiusServerConfig['tls']>, cert: string, key: string
beforeAll(async () => {
  await mkdir(path.resolve('.tmp'), { recursive: true, mode: 0o700 })
  directory = await mkdtemp(path.resolve('.tmp/tls-unit-'))
  const modulePath = path.resolve('tools/radius/tls-fixture.mjs')
  const fixture = await import(modulePath) as { createTlsFixture: (dir: string, subnet: string) => Promise<NonNullable<RadiusServerConfig['tls']>> }
  tls = await fixture.createTlsFixture(directory, '127.0.0.1/32')
  cert = await readFile(path.join(directory, 'server.pem'), 'utf8'); key = await readFile(path.join(directory, 'server.key'), 'utf8')
}, 20000)
afterAll(async () => { if (directory) await rm(directory, { recursive: true, force: true }) })
async function exercise(handler: (socket: TLSSocket) => void, override: Partial<NonNullable<RadiusServerConfig['tls']>> = {}, resilient = false): Promise<string> {
  const sockets = new Set<TLSSocket>()
  const server = createServer({ key, cert, ca: tls.caCert, requestCert: true, rejectUnauthorized: true }, socket => { sockets.add(socket); handler(socket) })
  server.on('tlsClientError', () => {})
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('fixture')
  try { return await (resilient ? new RadiusResilientClient() : new RadiusTlsClient()).authenticate({ tenantId: 1, address: '127.0.0.1', port: address.port, secret: 'radsec', transport: 'tls', timeoutMs: 800, tls: { ...tls, ...override }, ...(resilient ? { secondary: { address: '127.0.0.1', port: address.port, serverName: tls.serverName } } : {}) }, 'user', 'password') }
  finally { for (const socket of sockets) socket.destroy(); await new Promise<void>(resolve => server.close(() => resolve())) }
}
function response(request: Buffer): Buffer {
  const result = Buffer.concat([Buffer.from([2, request[1]!, 0, 38]), request.subarray(4, 20), Buffer.from([80, 18]), Buffer.alloc(16)])
  createHmac('md5', 'radsec').update(result).digest().copy(result, 22)
  createHash('md5').update(result).update('radsec').digest().copy(result, 4)
  return result
}
describe('real TLS mutual authentication and framing', () => {
  const configured = () => ({ tenantId: 1, address: '127.0.0.1', port: 2083, transport: 'tls', tls: { ...tls }, secondary: { address: '127.0.0.2', port: 2083, serverName: 'radius.example.test' } })
  it('validates matching TLS material, copies endpoints and derives the protocol secret', () => {
    const input = configured()
    const saved = RadiusConfiguration.fromEntries([input]).get(1)!
    input.tls.serverName = 'changed.example.test'
    input.secondary.address = '127.0.0.3'
    expect(saved.secret).toBe('radsec')
    expect(saved.tls?.serverName).toBe(tls.serverName)
    expect(saved.secondary?.address).toBe('127.0.0.2')
    expect(Object.isFrozen(saved.tls)).toBe(true)
    expect(Object.isFrozen(saved.secondary)).toBe(true)
  })
  it.each([
    { serverName: '' }, { serverName: 'invalid name' }, { serverName: 'a'.repeat(254) },
    { caCert: 'not a certificate'.repeat(8) }, { clientCert: 'invalid certificate'.repeat(8) },
    { clientKey: 'invalid private key'.repeat(8) }, { caCert: 'x'.repeat(16385) },
    { clientKey: '' }, { unknown: 'field' },
  ])('rejects malformed TLS configuration without revealing material (case %#)', override => {
    expect(() => RadiusConfiguration.fromEntries([{ ...configured(), tls: { ...tls, ...override } }])).toThrow('RADIUS_CONFIGURATION_INVALID')
  })
  it('rejects valid certificates paired with a different private key', () => {
    expect(() => RadiusConfiguration.fromEntries([{ ...configured(), tls: { ...tls, clientKey: key } }])).toThrow('RADIUS_CONFIGURATION_INVALID')
  })
  it.each([
    { address: '8.8.8.8' }, { port: 0 }, { port: 65536 }, { port: 2083.5 },
    { serverName: undefined }, { serverName: 'invalid name' }, { extra: true },
  ])('rejects invalid TLS secondary endpoint: %j', override => {
    const input = configured()
    expect(() => RadiusConfiguration.fromEntries([{ ...input, secondary: { ...input.secondary, ...override } }])).toThrow('RADIUS_CONFIGURATION_INVALID')
  })
  it('rejects unsupported transport and TLS material attached to UDP', () => {
    expect(() => RadiusConfiguration.fromEntries([{ ...configured(), transport: 'tcp' }])).toThrow('RADIUS_CONFIGURATION_INVALID')
    expect(() => RadiusConfiguration.fromEntries([{ ...configured(), transport: 'udp', secret: 's'.repeat(32) }])).toThrow('RADIUS_CONFIGURATION_INVALID')
  })
  it('bounds aggregate TLS configuration bytes even when each tenant is valid', () => {
    expect(() => RadiusConfiguration.fromEntries(Array.from({ length: 32 }, (_, index) => ({ ...configured(), tenantId: index + 1 })))).toThrow('RADIUS_CONFIGURATION_INVALID')
  })
  it.each(['production', 'test'])('accepts authenticated TLS response split across TCP writes in %s', async mode => {
    vi.stubEnv('NODE_ENV', mode)
    try {
      await expect(exercise(socket => socket.once('data', (data: Buffer) => { const reply = response(data); socket.write(reply.subarray(0, 3)); setTimeout(() => socket.write(reply.subarray(3)), 5) }))).resolves.toBe('accept')
    } finally { vi.unstubAllEnvs() }
  })
  it('rejects an expired server certificate', async () => {
    const signed = spawnSync('openssl', ['x509', '-req', '-in', 'server.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'expired.pem', '-days', '0', '-extfile', 'server.ext'], { cwd: directory, encoding: 'utf8' })
    expect(signed.status).toBe(0)
    const original = cert
    cert = await readFile(path.join(directory, 'expired.pem'), 'utf8')
    try { await expect(exercise(() => {})).rejects.toMatchObject({ category: 'security' }) }
    finally { cert = original }
  })
  it('rejects mismatched peer name without sending credentials', async () => {
    let received = false
    await expect(exercise(socket => socket.on('data', () => { received = true }), { serverName: 'wrong.example.test' })).rejects.toMatchObject({ category: 'security' })
    expect(received).toBe(false)
  })
  it('rejects truncated response as security failure', async () => {
    await expect(exercise(socket => socket.once('data', () => socket.end(Buffer.from([2, 1, 0, 38, 0]))))).rejects.toMatchObject({ category: 'security' })
  })
  it('does not fail over after a partial TLS frame stalls until timeout', async () => {
    let attempts = 0
    await expect(exercise(socket => { attempts++; socket.once('data', () => socket.write(Buffer.from([2, 1, 0, 38, 0]))) }, {}, true)).rejects.toMatchObject({ category: 'security' })
    expect(attempts).toBe(1)
  })
  it('rejects oversized frame header', async () => {
    await expect(exercise(socket => socket.once('data', () => socket.write(Buffer.from([2, 1, 255, 255]))))).rejects.toMatchObject({ category: 'security' })
  })
  it('rejects untrusted CA and absent client certificate', async () => {
    await expect(exercise(() => {}, { caCert: cert })).rejects.toMatchObject({ category: 'security' })
    await expect(exercise(() => {}, { clientCert: '', clientKey: '' })).rejects.toMatchObject({ category: 'security' })
  })
  it.each([null, false, 0, '', []])('rejects malformed secondary %j', secondary => {
    expect(() => RadiusConfiguration.fromEntries([{ tenantId: 1, address: '127.0.0.1', port: 1812, secret: 's'.repeat(32), secondary }])).toThrow()
  })
  it('rejects duplicate primary/secondary', () => {
    expect(() => RadiusConfiguration.fromEntries([{ tenantId: 1, address: '127.0.0.1', port: 1812, secret: 's'.repeat(32), secondary: { address: '127.0.0.1', port: 1812 } }])).toThrow()
  })
})
