import { randomUUID } from 'node:crypto'
import type { Duplex } from 'node:stream'
import type { Redis } from 'ioredis'
import { SftpFramedStream } from './sftp-framed-stream.js'
import { SFTP_AGENT_CHANNEL, SftpAgentCodec, type SftpAgentContext, type SftpAgentMessage, type SftpAgentOffer } from './sftp-agent-wire.js'

type Content<T = SftpAgentMessage> = T extends SftpAgentMessage ? Omit<T, 'from' | 'to' | 'id' | 'sentAt'> : never
export interface SftpAgentOwner {
  offer(context: SftpAgentContext): Promise<SftpAgentOffer | null>
  open(context: SftpAgentContext, offer: SftpAgentOffer, signal: AbortSignal): Promise<Duplex>
  revalidate(context: SftpAgentContext): Promise<void>
}
interface OfferRecord { peer: string; context: SftpAgentContext; offer: SftpAgentOffer; used: boolean }
interface Channel {
  peer: string; stream: SftpFramedStream; ready: boolean; raw?: Duplex
  lastSeen: number; createdAt: number; context?: SftpAgentContext; checking: boolean
  accepted?: (() => void) | undefined; rejected?: ((error: Error) => void) | undefined
  abort: AbortController
}
export interface SftpAgentSelection { owner: string; id: string; offer: SftpAgentOffer; context: SftpAgentContext }
const failure = (): Error => new Error('SFTP_AGENT_TRANSPORT_UNAVAILABLE')
const MAX_CHANNELS = 8
const MAX_OFFERS = 128
function sameOffer(a: SftpAgentOffer, b: SftpAgentOffer): boolean {
  return a.agentId === b.agentId && a.generation === b.generation && a.source === b.source
    && a.isDefault === b.isDefault && a.priority === b.priority
    && a.connectedAt === b.connectedAt && a.expiresAt === b.expiresAt
}

/** Ephemeral TCP forwarding only. Transfer state, reservations and idempotency stay in MySQL. */
export class SftpAgentBus {
  private generation = randomUUID()
  private publisher: Redis | undefined
  private subscriber: Redis | undefined
  private starting: Promise<void> | undefined
  private online = false
  private stopped = false
  private timer?: ReturnType<typeof setInterval>
  private publicationBytes = 0
  private readonly codec: SftpAgentCodec
  private readonly channels = new Map<string, Channel>()
  private readonly opening = new Set<string>()
  private readonly offering = new Set<string>()
  private readonly offers = new Map<string, OfferRecord>()
  private readonly discoveries = new Map<string, { context: SftpAgentContext; offers: SftpAgentSelection[]; finish: (error?: Error) => void }>()

  constructor(private readonly redis: Redis, secret: string, private readonly owner?: SftpAgentOwner) {
    this.codec = new SftpAgentCodec(secret)
  }

  private reservations(): number {
    return this.channels.size + [...this.opening].filter(id => !this.channels.has(id)).length
  }

  start(): Promise<void> {
    if (this.stopped) return Promise.reject(failure())
    if (this.online) return Promise.resolve()
    if (this.starting) return this.starting
    this.starting = this.connect().finally(() => { this.starting = undefined })
    return this.starting
  }

  private async connect(): Promise<void> {
    this.generation = randomUUID()
    const options = { lazyConnect: true, enableOfflineQueue: false, autoResendUnfulfilledCommands: false,
      autoResubscribe: false, maxRetriesPerRequest: 0, retryStrategy: (): null => null,
      connectTimeout: 3000, commandTimeout: 2000 }
    const publisher = this.redis.duplicate(options)
    const subscriber = this.redis.duplicate(options)
    this.publisher = publisher
    this.subscriber = subscriber
    const lost = (): void => { if (this.publisher === publisher) this.invalidate() }
    publisher.on('error', lost); publisher.on('close', lost)
    subscriber.on('error', lost); subscriber.on('close', lost)
    subscriber.on('message', (channel, raw) => {
      if (!this.online) return
      const message = this.codec.decode(raw, channel, this.generation)
      if (message) void this.receive(message).catch(() => this.close(message.id))
    })
    try {
      await Promise.all([publisher.connect(), subscriber.connect()])
      await subscriber.subscribe(SFTP_AGENT_CHANNEL + this.generation)
      if (this.owner) await subscriber.subscribe(SFTP_AGENT_CHANNEL + 'discover')
      if (this.publisher !== publisher || this.stopped) throw failure()
      this.online = true
      this.timer = setInterval(() => this.tick(), 3000)
      this.timer.unref()
    } catch (error) { this.invalidate(); throw error }
  }

  private async send(peer: string, id: string, content: Content): Promise<void> {
    if (!this.online || !this.publisher) throw failure()
    const wire = this.codec.encode({ ...content, from: this.generation, to: peer, id, sentAt: Date.now() })
    const size = Buffer.byteLength(wire)
    if (this.publicationBytes + size > 2 * 1024 * 1024) throw failure()
    this.publicationBytes += size
    try {
      const delivered = await this.publisher.publish(SFTP_AGENT_CHANNEL + (peer === '*' ? 'discover' : peer), wire)
      if (peer !== '*' && delivered !== 1) throw failure()
    } finally { this.publicationBytes -= size }
  }

  async select(context: SftpAgentContext): Promise<SftpAgentSelection> {
    await this.start()
    if (this.discoveries.size >= MAX_CHANNELS || this.reservations() >= MAX_CHANNELS) throw failure()
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const finish = (error?: Error): void => {
        const pending = this.discoveries.get(id)
        this.discoveries.delete(id)
        clearTimeout(timer)
        if (!pending) return
        const offers = pending.offers.filter(value => value.offer.expiresAt > Date.now())
        offers.sort((a, b) => (a.offer.source === 'user' ? 0 : 1) - (b.offer.source === 'user' ? 0 : 1)
          || Number(b.offer.isDefault) - Number(a.offer.isDefault) || a.offer.priority - b.offer.priority || b.offer.connectedAt - a.offer.connectedAt
          || a.offer.agentId - b.offer.agentId || a.owner.localeCompare(b.owner))
        if (error || !offers[0]) reject(error ?? failure())
        else resolve(offers[0])
      }
      const timer = setTimeout(() => finish(), 1000)
      this.discoveries.set(id, { context, offers: [], finish })
      void this.send('*', id, { type: 'discover', context }).catch(() => finish(failure()))
    })
  }

  async open(selection: SftpAgentSelection): Promise<SftpFramedStream> {
    if (!this.online || selection.offer.expiresAt <= Date.now() || this.channels.has(selection.id) || this.reservations() >= MAX_CHANNELS) throw failure()
    const channel = this.makeChannel(selection.id, selection.owner)
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(failure()), 40_000)
        channel.accepted = (): void => { clearTimeout(timer); resolve() }
        channel.rejected = (error): void => { clearTimeout(timer); reject(error) }
        void this.send(selection.owner, selection.id, { type: 'open', offer: selection.offer }).catch(() => channel.rejected?.(failure()))
      })
      return channel.stream
    } catch (error) { this.close(selection.id); throw error }
  }

  private makeChannel(id: string, peer: string): Channel {
    const stream = new SftpFramedStream(frame => this.send(peer, id, { type: 'frame', frame }))
    const channel: Channel = { peer, stream, ready: false, lastSeen: Date.now(), createdAt: Date.now(), checking: false, abort: new AbortController() }
    this.channels.set(id, channel)
    stream.once('close', () => {
      channel.abort.abort()
      channel.raw?.destroy()
      channel.rejected?.(failure())
      this.channels.delete(id)
    })
    return channel
  }

  private async receive(message: SftpAgentMessage): Promise<void> {
    if (message.type === 'discover') { await this.discover(message); return }
    if (message.type === 'offer') {
      const discovery = this.discoveries.get(message.id)
      if (discovery && discovery.offers.length < MAX_OFFERS && !discovery.offers.some(value => value.owner === message.from)) {
        discovery.offers.push({ owner: message.from, id: message.id, offer: message.offer, context: discovery.context })
      }
      return
    }
    if (message.type === 'open') { await this.accept(message); return }
    const channel = this.channels.get(message.id)
    if (!channel || channel.peer !== message.from) return
    channel.lastSeen = Date.now()
    if (message.type === 'close') { this.close(message.id); return }
    if (message.type === 'ready') {
      if (channel.ready || !channel.accepted) { this.close(message.id); return }
      channel.ready = true; channel.accepted(); channel.accepted = undefined; channel.rejected = undefined
      return
    }
    if (!channel.ready) { this.close(message.id); return }
    if (message.type === 'frame') channel.stream.receive(message.frame)
    if (message.type === 'ping') await this.send(message.from, message.id, { type: 'pong' })
  }

  private async discover(message: Extract<SftpAgentMessage, { type: 'discover' }>): Promise<void> {
    if (!this.owner || this.offers.has(message.id) || this.offers.size >= MAX_OFFERS || this.reservations() >= MAX_CHANNELS || this.offering.size >= MAX_CHANNELS) return
    // Reserve before awaiting authorization; duplicates cannot multiply database calls or opens.
    const record: OfferRecord = { peer: message.from, context: message.context, used: false,
      offer: { agentId: 1, generation: this.generation, source: 'tenant', isDefault: false, priority: 100, connectedAt: 0, expiresAt: Date.now() + 5000 } }
    this.offers.set(message.id, record)
    const generation = this.generation
    this.offering.add(message.id)
    const offer = await this.owner.offer(message.context).finally(() => this.offering.delete(message.id))
    if (!offer || !this.online || generation !== this.generation || record.offer.expiresAt <= Date.now()) return
    record.offer = offer
    await this.send(message.from, message.id, { type: 'offer', offer })
  }

  private async accept(message: Extract<SftpAgentMessage, { type: 'open' }>): Promise<void> {
    const record = this.offers.get(message.id)
    if (!record || record.used || !this.owner || record.peer !== message.from || record.offer.expiresAt <= Date.now()
      || !sameOffer(record.offer, message.offer) || this.reservations() >= MAX_CHANNELS) return
    record.used = true
    this.opening.add(message.id)
    const channel = this.makeChannel(message.id, message.from)
    channel.context = record.context
    const timer = setTimeout(() => this.close(message.id), 40_000)
    timer.unref()
    try {
      const raw = await this.owner.open(record.context, record.offer, channel.abort.signal)
      if (channel.stream.destroyed || !this.online) { raw.destroy(); return }
      channel.raw = raw
      raw.on('error', () => this.close(message.id))
      raw.once('close', () => this.close(message.id))
      channel.ready = true
      await this.send(message.from, message.id, { type: 'ready' })
      if (channel.stream.destroyed) { raw.destroy(); return }
      channel.stream.pipe(raw).pipe(channel.stream)
    } finally { clearTimeout(timer); this.opening.delete(message.id) }
  }

  private tick(): void {
    const now = Date.now()
    // Keep tombstones beyond the signed message acceptance window; never reuse an open ID.
    for (const [id, record] of this.offers) if (record.offer.expiresAt + 60_000 < now) this.offers.delete(id)
    for (const [id, channel] of this.channels) {
      if (now - channel.createdAt > 10 * 60_000 || (channel.ready && now - channel.lastSeen > 15_000)) { this.close(id); continue }
      if (channel.ready) void this.send(channel.peer, id, { type: 'ping' }).catch(() => this.close(id))
      if (channel.context && this.owner && !channel.checking) {
        channel.checking = true
        const timer = setTimeout(() => this.close(id), 3000)
        void this.owner.revalidate(channel.context).catch(() => this.close(id)).finally(() => { clearTimeout(timer); channel.checking = false })
      }
    }
  }

  private close(id: string): void {
    const channel = this.channels.get(id)
    if (!channel) return
    channel.abort.abort()
    channel.raw?.destroy()
    channel.stream.destroy(failure())
  }

  private invalidate(): void {
    this.online = false
    clearInterval(this.timer)
    const publisher = this.publisher, subscriber = this.subscriber
    this.publisher = undefined; this.subscriber = undefined
    for (const id of this.channels.keys()) this.close(id)
    for (const discovery of this.discoveries.values()) discovery.finish(failure())
    this.offers.clear()
    publisher?.disconnect(); subscriber?.disconnect()
  }

  stop(): void { this.stopped = true; this.invalidate() }
  activeCount(): number { return this.reservations() }
}
