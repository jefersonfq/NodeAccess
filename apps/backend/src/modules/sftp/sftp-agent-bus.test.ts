import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { randomUUID } from 'node:crypto'
import type { Redis } from 'ioredis'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SftpAgentBus, type SftpAgentOwner } from './sftp-agent-bus.js'
import { SftpAgentCodec, SFTP_AGENT_CHANNEL, type SftpAgentContext, type SftpAgentMessage, type SftpAgentOffer } from './sftp-agent-wire.js'

function readMessage(raw: string): SftpAgentMessage { return JSON.parse((JSON.parse(raw) as { body: string }).body) as SftpAgentMessage }
class Network {
  peers = new Set<Connection>()
  messages: Array<{ channel: string; raw: string }> = []
  drop: (message: SftpAgentMessage) => boolean = () => false
  client() { return new Connection(this) as unknown as Redis }
  publish(channel: string, raw: string): number {
    this.messages.push({ channel, raw })
    const peers = [...this.peers].filter(peer => peer.channels.has(channel))
    const message = readMessage(raw)
    if (!this.drop(message)) for (const peer of peers) queueMicrotask(() => peer.emit('message', channel, raw))
    return peers.length
  }
}
class Connection extends EventEmitter {
  channels = new Set<string>()
  constructor(private readonly network: Network) { super() }
  duplicate() { return new Connection(this.network) }
  connect() { this.network.peers.add(this); return Promise.resolve() }
  subscribe(channel: string) { this.channels.add(channel); return Promise.resolve() }
  publish(channel: string, raw: string) { return Promise.resolve(this.network.publish(channel, raw)) }
  disconnect() { this.network.peers.delete(this); this.emit('close') }
}
const context: SftpAgentContext = { hostId: 7, hostFingerprint: 'a'.repeat(64), principal: {
  sub: '2', tenantId: 3, role: 'user', isPlatformAdmin: false, canManageHosts: false, canViewLiveSessions: false, sessionVersion: 1,
} }
const buses: SftpAgentBus[] = []
function bus(network: Network, owner?: SftpAgentOwner) {
  const value = new SftpAgentBus(network.client(), 'fixture-secret', owner)
  buses.push(value)
  return value
}
function owner(source: 'user' | 'tenant' = 'user') {
  const raw = new PassThrough()
  const generation = randomUUID()
  // Deliberately differs from the decoder property order, as the real owner does.
  return { raw, offer: vi.fn(() => Promise.resolve({ agentId: source === 'user' ? 1 : 2, generation, isDefault: false, priority: 100, connectedAt: Date.now(), source, expiresAt: Date.now() + 5000 })),
    open: vi.fn((_context: SftpAgentContext, _offer: SftpAgentOffer, _signal: AbortSignal) => Promise.resolve(raw)), revalidate: vi.fn(() => Promise.resolve()) }
}
beforeEach(() => vi.useFakeTimers())
afterEach(() => { for (const value of buses.splice(0)) value.stop(); vi.useRealTimers() })
async function select(client: SftpAgentBus) {
  const result = client.select(context)
  await vi.advanceTimersByTimeAsync(1001)
  return result
}
async function connect(client: SftpAgentBus) {
  const selection = await select(client)
  const promise = client.open(selection)
  await vi.advanceTimersByTimeAsync(1)
  return promise
}

describe('multi-gateway SFTP transport', () => {
  it('preserves the tenant default preference across gateway instances', async () => {
    const network = new Network(), preferred = owner('tenant'), other = owner('tenant')
    const preferredOffer = await preferred.offer()
    preferred.offer.mockImplementation(() => Promise.resolve({ ...preferredOffer, agentId: 20, isDefault: true, expiresAt: Date.now() + 5000 }))
    const a = bus(network, preferred), b = bus(network, other), client = bus(network)
    await Promise.all([a.start(), b.start()])
    await connect(client)
    expect(preferred.open).toHaveBeenCalledOnce()
    expect(other.open).not.toHaveBeenCalled()
  })

  it('preserves lower numeric pool priority ahead of a newer agent', async () => {
    const network = new Network(), preferred = owner('tenant'), other = owner('tenant')
    const preferredOffer = await preferred.offer()
    preferred.offer.mockImplementation(() => Promise.resolve({ ...preferredOffer, agentId: 20, priority: 1, connectedAt: 1, expiresAt: Date.now() + 5000 }))
    const a = bus(network, preferred), b = bus(network, other), client = bus(network)
    await Promise.all([a.start(), b.start()])
    await connect(client)
    expect(preferred.open).toHaveBeenCalledOnce()
    expect(other.open).not.toHaveBeenCalled()
  })

  it('keeps the opening reservation after abort until the pending operation actually ends', async () => {
    const network = new Network(), gateway = owner(), server = bus(network, gateway), client = bus(network)
    let release!: (stream: PassThrough) => void
    gateway.open.mockImplementation(() => new Promise(resolve => { release = resolve }))
    await server.start()
    const selection = await select(client)
    const pending = client.open(selection)
    const assertion = expect(pending).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(1)
    client.stop()
    await vi.advanceTimersByTimeAsync(40_001)
    await assertion
    expect(server.activeCount()).toBe(1)
    expect(gateway.open.mock.calls[0]?.[2].aborted).toBe(true)
    release(gateway.raw)
    await vi.advanceTimersByTimeAsync(1)
    expect(gateway.raw.destroyed).toBe(true)
    expect(server.activeCount()).toBe(0)
  })

  it('chooses one user-agent owner across gateways and transports bytes without opening the other', async () => {
    const network = new Network(), user = owner(), tenant = owner('tenant')
    const first = bus(network, tenant), second = bus(network, user), client = bus(network)
    await Promise.all([first.start(), second.start()])
    const socket = await connect(client)
    const received: Buffer[] = []
    socket.on('data', (chunk: Buffer) => received.push(chunk))
    socket.write(Buffer.alloc(100_000, 53))
    await vi.advanceTimersByTimeAsync(5)
    expect(Buffer.concat(received)).toEqual(Buffer.alloc(100_000, 53))
    expect(user.open).toHaveBeenCalledOnce()
    expect(tenant.open).not.toHaveBeenCalled()
    const opening = network.messages.find(item => readMessage(item.raw).type === 'open')!
    network.publish(opening.channel, opening.raw)
    await vi.advanceTimersByTimeAsync(1)
    expect(user.open).toHaveBeenCalledOnce()
  })

  it('does not open any route when discovery expires without an offer', async () => {
    const network = new Network(), client = bus(network)
    const pending = client.select(context)
    const assertion = expect(pending).rejects.toThrow('SFTP_AGENT_TRANSPORT_UNAVAILABLE')
    await vi.advanceTimersByTimeAsync(1001)
    await assertion
    expect(network.messages.some(item => readMessage(item.raw).type === 'open')).toBe(false)
  })

  it('closes both sides when the originating login is revoked', async () => {
    const network = new Network(), gateway = owner(), server = bus(network, gateway), client = bus(network)
    await server.start()
    const socket = await connect(client)
    gateway.revalidate.mockRejectedValue(new Error('login revoked'))
    await vi.advanceTimersByTimeAsync(3001)
    expect(socket.destroyed).toBe(true)
    expect(gateway.raw.destroyed).toBe(true)
  })

  it('invalidates existing streams on Redis disconnect and never reattaches them', async () => {
    const network = new Network(), gateway = owner(), server = bus(network, gateway), client = bus(network)
    await server.start()
    const socket = await connect(client)
    for (const peer of [...network.peers]) peer.disconnect()
    await vi.advanceTimersByTimeAsync(1)
    expect(socket.destroyed).toBe(true)
    expect(gateway.raw.destroyed).toBe(true)
    await client.start()
    expect(client.activeCount()).toBe(0)
    expect(gateway.open).toHaveBeenCalledOnce()
  })

  it('lost ready ACK aborts the single attempted TCP opening without retry', async () => {
    const network = new Network(), gateway = owner(), server = bus(network, gateway), client = bus(network)
    network.drop = message => message.type === 'ready'
    await server.start()
    const selection = await select(client)
    const pending = client.open(selection)
    const assertion = expect(pending).rejects.toThrow('SFTP_AGENT_TRANSPORT_UNAVAILABLE')
    await vi.advanceTimersByTimeAsync(40_001)
    await assertion
    expect(gateway.open).toHaveBeenCalledOnce()
    expect(gateway.raw.destroyed).toBe(true)
  })
})

describe('signed transport envelopes', () => {
  it('binds the message to recipient, channel, signature and freshness', () => {
    const codec = new SftpAgentCodec('fixture-secret'), recipient = randomUUID()
    const message: SftpAgentMessage = { type: 'ready', id: randomUUID(), from: randomUUID(), to: recipient, sentAt: Date.now() }
    const encoded = codec.encode(message), channel = SFTP_AGENT_CHANNEL + recipient
    expect(codec.decode(encoded, channel, recipient)).toEqual(message)
    expect(codec.decode(encoded, channel + 'wrong', recipient)).toBeNull()
    expect(codec.decode(encoded, channel, randomUUID())).toBeNull()
    expect(codec.decode(encoded, channel, recipient, Date.now() + 30_001)).toBeNull()
    expect(new SftpAgentCodec('wrong-secret').decode(encoded, channel, recipient)).toBeNull()
    const tampered = JSON.parse(encoded) as { body: string }; tampered.body = tampered.body.replace('ready', 'close')
    expect(codec.decode(JSON.stringify(tampered), channel, recipient)).toBeNull()
    expect(codec.decode('x'.repeat(100_000), channel, recipient)).toBeNull()
  })
})
