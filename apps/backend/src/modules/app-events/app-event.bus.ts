import { assertCurrentUserSession } from '../auth/current-session.js'
import type { Redis } from 'ioredis'
import type { WebSocket } from 'ws'
import jwt from 'jsonwebtoken'
import { env } from '../../config/env.js'
import { logger } from '../../config/logger.js'
import type { JwtPayload } from '../../shared/guards.js'

export const LOGIN_SESSION_REFS_PER_EVENT = 100
const CHANNEL = 'nodeaccess:app-events'

export interface InventoryAclChangedEvent {
  type: 'inventory_acl_changed'
  tenantId: number
  inventoryNodeId: number
  hostId: number | null
  actorId: number
  principalType: 'USER' | 'GROUP' | 'ROLE'
  principalId: number
  action: 'upsert' | 'delete' | 'move' | 'repair'
  changedAt: string
}

export interface UserAclMembershipChangedEvent {
  type: 'user_acl_membership_changed'
  tenantId: number
  userId: number
  actorId: number
  previousGroupIds: number[]
  nextGroupIds: number[]
  changedAt: string
}

export interface UserSessionsRevokedEvent {
  type: 'user_sessions_revoked'
  tenantId: number
  userId: number
  sessionVersion: number
  reason: 'logout_all' | 'user_deactivated' | 'permissions_changed'
  changedAt: string
}

/** NA-0226 — internal only (never sent to browsers): close runtime resources opened by these login sessions. */
export interface LoginSessionsRevokedEvent {
  type: 'login_sessions_revoked'
  tenantId: number
  userId: number
  refs: string[]
  changedAt: string
}

export interface SessionPresenceChangedEvent {
  type: 'session_presence_changed'
  tenantId: number
  hostId: number
  sessionId: number | null
  userId: number | null
  action: 'started' | 'ended' | 'timeout' | 'cleanup' | 'reconnected'
  changedAt: string
}

export interface TerminalHighlightsChangedEvent {
  type: 'terminal_highlights_changed'
  tenantId: number
  userIds: number[]
  actorId: number
  changedAt: string
}

export type AppEvent = UserSessionsRevokedEvent | LoginSessionsRevokedEvent | InventoryAclChangedEvent | UserAclMembershipChangedEvent | SessionPresenceChangedEvent | TerminalHighlightsChangedEvent
type AppEventHandler = (event: AppEvent) => void | Promise<void>

interface Client {
  ws: WebSocket
  tenantId: number
  userId: number
  authTenantId: number
  sessionVersion: number
}

function sendJson(ws: WebSocket, message: object): boolean {
  if (ws.readyState !== 1) return false
  try {
    ws.send(JSON.stringify(message))
    return true
  } catch (err) {
    logger.warn({ err }, 'Falha ao enviar evento para cliente websocket')
    return false
  }
}

async function parseAuthenticatedToken(token: string | undefined): Promise<JwtPayload | null> {
  if (!token) return null
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload
    if (payload.stage !== 'authenticated') return null
    await assertCurrentUserSession(payload)
    return payload
  } catch {
    return null
  }
}

function shouldSendToClient(client: Client, event: AppEvent): boolean {
  if (event.type === 'login_sessions_revoked') return false
  if (event.type === 'user_sessions_revoked') return client.authTenantId === event.tenantId && client.userId === event.userId && client.sessionVersion < event.sessionVersion
  if (client.tenantId !== event.tenantId) return false
  if (event.type === 'user_acl_membership_changed') return client.userId === event.userId
  if (event.type === 'terminal_highlights_changed') return event.userIds.length === 0 || event.userIds.includes(client.userId)
  return true
}

function isIntegerArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => Number.isInteger(item))
}

function isValidAppEvent(event: Partial<AppEvent>): event is AppEvent {
  if (!Number.isInteger(event.tenantId) || typeof event.changedAt !== 'string') {
    return false
  }

  if (event.type === 'user_sessions_revoked') {
    return Number.isSafeInteger(event.userId) && event.userId! > 0
      && Number.isSafeInteger(event.sessionVersion) && event.sessionVersion! >= 0
      && ['logout_all', 'user_deactivated', 'permissions_changed'].includes(String(event.reason))
  }

  if (event.type === 'login_sessions_revoked') {
    return Number.isSafeInteger(event.userId) && event.userId! > 0
      && Array.isArray(event.refs) && event.refs.length > 0 && event.refs.length <= LOGIN_SESSION_REFS_PER_EVENT
      && event.refs.every(ref => typeof ref === 'string' && /^[0-9a-f]{32}$/.test(ref))
  }

  if (event.type === 'inventory_acl_changed') {
    return Number.isInteger(event.actorId)
      && Number.isInteger(event.inventoryNodeId)
      && (event.hostId === null || Number.isInteger(event.hostId))
      && ['USER', 'GROUP', 'ROLE'].includes(String(event.principalType))
      && Number.isInteger(event.principalId)
      && ['upsert', 'delete', 'move', 'repair'].includes(String(event.action))
  }

  if (event.type === 'user_acl_membership_changed') {
    return Number.isInteger(event.actorId)
      && Number.isInteger(event.userId)
      && isIntegerArray(event.previousGroupIds)
      && isIntegerArray(event.nextGroupIds)
  }

  if (event.type === 'session_presence_changed') {
    return Number.isInteger(event.hostId)
      && (event.sessionId === null || Number.isInteger(event.sessionId))
      && (event.userId === null || Number.isInteger(event.userId))
      && ['started', 'ended', 'timeout', 'cleanup', 'reconnected'].includes(String(event.action))
  }

  if (event.type === 'terminal_highlights_changed') {
    return Number.isInteger(event.actorId) && isIntegerArray(event.userIds)
  }

  return false
}

export class AppEventBus {
  private subscriber: Redis | null = null
  private readonly clients = new Set<Client>()
  private readonly handlers = new Set<AppEventHandler>()

  constructor(private readonly redis: Redis) {}

  async publish(event: AppEvent): Promise<void> {
    await this.redis.publish(CHANNEL, JSON.stringify(event))
  }

  onEvent(handler: AppEventHandler): () => void {
    this.handlers.add(handler)
    return () => {
      this.handlers.delete(handler)
    }
  }

  async subscribe(ws: WebSocket, token: string | undefined): Promise<void> {
    const principal = await parseAuthenticatedToken(token)
    if (!principal) {
      sendJson(ws, { type: 'error', message: 'Token inválido' })
      ws.close(1008)
      return
    }

    if (ws.readyState !== 1) return
    const client: Client = { ws, tenantId: principal.tenantId, userId: Number(principal.sub),
      authTenantId: principal.platformTenantId ?? principal.tenantId, sessionVersion: principal.sessionVersion ?? 0 }
    this.clients.add(client)
    ws.once('close', () => {
      this.clients.delete(client)
    })
    try { await assertCurrentUserSession(principal) } catch {
      this.clients.delete(client)
      ws.close(1008, 'Sessão revogada')
      return
    }
    if (!this.clients.has(client) || ws.readyState !== 1) return
    sendJson(ws, { type: 'connected' })
  }

  async start(): Promise<void> {
    if (this.subscriber) return
    const subscriber = this.redis.duplicate()
    subscriber.on('error', (err) => {
      logger.warn({ err }, 'Falha no subscriber de eventos do app')
    })
    subscriber.on('message', (_channel, raw) => {
      this.handleMessage(raw)
    })
    await subscriber.connect()
    await subscriber.subscribe(CHANNEL)
    this.subscriber = subscriber
  }

  async stop(): Promise<void> {
    const subscriber = this.subscriber
    this.subscriber = null
    if (!subscriber) return
    await subscriber.unsubscribe(CHANNEL).catch(() => {})
    subscriber.disconnect()
  }

  private handleMessage(raw: string): void {
    try {
      const event = JSON.parse(raw) as Partial<AppEvent>
      if (!isValidAppEvent(event)) return

      for (const client of this.clients) {
        if (!shouldSendToClient(client, event)) continue
        if (!sendJson(client.ws, event)) this.clients.delete(client)
        if (event.type === 'user_sessions_revoked') {
          client.ws.close(1008, 'Sessão revogada')
          this.clients.delete(client)
        }
      }
      for (const handler of this.handlers) {
        Promise.resolve(handler(event)).catch((err) => {
          logger.warn({ err, eventType: event.type }, 'Falha ao processar evento interno do app')
        })
      }
    } catch (err) {
      logger.warn({ err }, 'Mensagem inválida de eventos do app')
    }
  }
}
