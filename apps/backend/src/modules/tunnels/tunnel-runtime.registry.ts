import { randomUUID } from 'node:crypto'
import type { Redis } from 'ioredis'
import { AppError } from '../../shared/errors.js'
import { logger } from '../../config/logger.js'
import type { TunnelInfo } from './tunnel.service.js'

const LEASE_MS = 15000
export type Publication = { type: 'publish'; agentId: number; port: number } | { type: 'unpublish' }
type Action = Publication | { type: 'close' }
type Identity = { id: string; userId: number; tenantId: number }
type Command = Identity & Action
type PublicationHandler = (id: string, userId: number, tenantId: number, action: Publication) => Promise<TunnelInfo>

function parseCommand(raw: Record<string, unknown>): Command | undefined {
  if (typeof raw.id !== 'string' || !Number.isSafeInteger(raw.userId) || !Number.isSafeInteger(raw.tenantId)) return
  const identity = { id: raw.id, userId: Number(raw.userId), tenantId: Number(raw.tenantId) }
  if (raw.type === 'close' || raw.type === 'unpublish') return { ...identity, type: raw.type }
  if (raw.type === 'publish' && Number.isSafeInteger(raw.agentId) && Number(raw.agentId) > 0
    && Number.isSafeInteger(raw.port) && Number(raw.port) >= 1024 && Number(raw.port) <= 65535) {
    return { ...identity, type: 'publish', agentId: Number(raw.agentId), port: Number(raw.port) }
  }
}


/** Leased discovery plus acknowledged commands addressed to the owning process. */
export class TunnelRuntimeRegistry {
  readonly id = randomUUID()
  private get prefix(): string { return `${this.index}:` }
  private subscriber: Redis | undefined
  private timer: ReturnType<typeof setInterval> | undefined
  private stopped = false
  private writing: Promise<void> = Promise.resolve()
  private replies = new Map<string, (error?: AppError) => void>()
  constructor(private readonly redis: Redis,
    private readonly snapshot: () => TunnelInfo[],
    private readonly closeLocal: (id: string, userId: number, tenantId: number) => Promise<void>,
    private readonly index = 'nodeaccess:tunnels:runtimes',
    private readonly changeLocal?: PublicationHandler,
  ) {}

  async start(): Promise<void> {
    if (this.subscriber) return
    this.stopped = false
    const subscriber = this.redis.duplicate()
    subscriber.on('error', error => logger.warn({ error }, 'Tunnel runtime subscriber unavailable'))
    subscriber.on('message', (_channel, raw) => { void this.handle(raw).catch(error => logger.warn({ error }, 'Tunnel runtime command failed')) })
    await subscriber.connect()
    await subscriber.subscribe(this.prefix + this.id)
    this.subscriber = subscriber
    await this.publish()
    this.timer = setInterval(() => { void this.publish().catch(error => logger.warn({ error }, 'Tunnel runtime heartbeat failed')) }, 3000)
    this.timer.unref()
  }

  publish(): Promise<void> {
    if (this.stopped) return Promise.resolve()
    // Serialize snapshots so a late OPEN cannot overwrite a subsequent CLOSE.
    this.writing = this.writing.catch(() => {}).then(async () => {
      const rows = this.snapshot().map(row => ({ ...row, runtimeId: this.id }))
      await this.redis.set(this.prefix + this.id + ':snapshot', JSON.stringify(rows), 'PX', LEASE_MS)
      await this.redis.zadd(this.index, Date.now() + LEASE_MS, this.id)
      await this.redis.zremrangebyscore(this.index, '-inf', Date.now() - 1)
    })
    return this.writing
  }

  async list(userId: number, tenantId: number): Promise<TunnelInfo[]> {
    try {
      const owners = await this.redis.zrangebyscore(this.index, Date.now(), '+inf')
      const snapshots = owners.length ? await this.redis.mget(...owners.map(id => this.prefix + id + ':snapshot')) : []
      const rows = snapshots.flatMap(raw => raw ? JSON.parse(raw) as TunnelInfo[] : [])
      // This process's live state is more recent than its last heartbeat.
      return [...rows.filter(row => row.runtimeId !== this.id), ...this.snapshot().map(row => ({ ...row, runtimeId: this.id }))]
        .filter(row => row.userId === userId && row.tenantId === tenantId)
    } catch {
      throw new AppError('Não foi possível consultar as instâncias de túneis. Tente novamente.', 503, 'TUNNEL_RUNTIME_UNAVAILABLE')
    }
  }

  async close(id: string, userId: number, tenantId: number, timeoutMs = 3000): Promise<void> {
    await this.dispatch({ type: 'close', id, userId, tenantId }, timeoutMs)
  }

  async publication(id: string, userId: number, tenantId: number, action: Publication): Promise<TunnelInfo> {
    // Agent handshake has a five second timeout. Allow time for ACL checks and snapshot publication.
    await this.dispatch({ ...action, id, userId, tenantId }, 10000)
    return this.findOwned(id, userId, tenantId)
  }

  private async findOwned(id: string, userId: number, tenantId: number): Promise<TunnelInfo> {
    const tunnel = (await this.list(userId, tenantId)).find(row => row.id === id)
    if (!tunnel) throw new AppError('Túnel não encontrado', 404, 'TUNNEL_NOT_FOUND')
    return tunnel
  }

  private async execute(command: Command): Promise<void> {
    const { id, userId, tenantId } = command
    if (command.type === 'close') {
      await this.closeLocal(id, userId, tenantId)
    } else {
      if (!this.changeLocal) throw new AppError('Publicação indisponível nesta instância', 503, 'TUNNEL_RUNTIME_UNAVAILABLE')
      await this.changeLocal(id, userId, tenantId, command)
    }
    await this.publish()
  }

  private async dispatch(command: Command, timeoutMs: number): Promise<void> {
    const tunnel = await this.findOwned(command.id, command.userId, command.tenantId)
    if (tunnel.runtimeId === this.id) return this.execute(command)
    if (!this.subscriber) throw new AppError('Controle de túneis indisponível', 503, 'TUNNEL_RUNTIME_UNAVAILABLE')
    const requestId = randomUUID()
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => finish(new AppError('A instância do túnel não confirmou a operação. Atualize e tente novamente.', 503, 'TUNNEL_RUNTIME_TIMEOUT')), timeoutMs)
      const finish = (error?: AppError): void => {
        clearTimeout(timer)
        this.replies.delete(requestId)
        if (error) reject(error)
        else resolve()
      }
      this.replies.set(requestId, finish)
      void this.redis.publish(this.prefix + tunnel.runtimeId, JSON.stringify({ ...command, requestId, replyTo: this.id, expiresAt: Date.now() + timeoutMs }))
        .catch(() => finish(new AppError('Controle de túneis indisponível', 503, 'TUNNEL_RUNTIME_UNAVAILABLE')))
    })
  }

  private async handle(raw: string): Promise<void> {
    let command: Record<string, unknown>
    try { command = JSON.parse(raw) as Record<string, unknown> } catch { return }
    if (!command || typeof command.requestId !== 'string') return
    if (command.type === 'reply') {
      const finish = this.replies.get(command.requestId)
      if (command.ok === true) finish?.()
      else if (typeof command.message === 'string' && typeof command.code === 'string' && Number.isInteger(command.statusCode)) {
        finish?.(new AppError(command.message, Number(command.statusCode), command.code))
      } else finish?.(new AppError('Não foi possível encerrar o túnel na instância responsável', 503, 'TUNNEL_RUNTIME_CLOSE_FAILED'))
      return
    }
    const action = parseCommand(command)
    if (!action || typeof command.replyTo !== 'string') return
    if (action.type !== 'close' && (!Number.isSafeInteger(command.expiresAt) || Number(command.expiresAt) <= Date.now())) return
    let failure: AppError | undefined
    try {
      await this.execute(action)
    } catch (error) {
      if (action.type === 'close') failure = new AppError('Não foi possível encerrar o túnel na instância responsável', 503, 'TUNNEL_RUNTIME_CLOSE_FAILED')
      else failure = error instanceof AppError && error.statusCode < 500
        ? error : new AppError('Não foi possível atualizar a publicação local. Atualize e tente novamente.', 503, 'TUNNEL_RUNTIME_UNAVAILABLE')
    }
    await this.redis.publish(this.prefix + command.replyTo, JSON.stringify({
      type: 'reply', requestId: command.requestId, ok: !failure,
      ...(failure && { code: failure.code, statusCode: failure.statusCode, message: failure.message }),
    }))
  }

  async stop(): Promise<void> {
    this.stopped = true
    clearInterval(this.timer)
    this.timer = undefined
    await this.writing.catch(() => {})
    await this.redis.zrem(this.index, this.id)
    await this.redis.del(this.prefix + this.id + ':snapshot')
    this.subscriber?.disconnect()
    this.subscriber = undefined
    for (const finish of this.replies.values()) finish(new AppError('Instância encerrando', 503, 'TUNNEL_RUNTIME_UNAVAILABLE'))
  }
}
