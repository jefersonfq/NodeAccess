import { z } from 'zod'
import { chromiumSession, database, extensionInfo } from './chromium'
import { publicKey, viaAgent, type AgentRoute } from '../core/agent-channel'

const host = 'com.nodeaccess.vault'
const lock = 'vault-transport'
const pref = 'vault-agent-route'
const native = (message: object): Promise<unknown> => chrome.runtime.sendNativeMessage(host, message)
const permission = { permissions: ['nativeMessaging'] }
const stored = z.object({ origin: z.string(), agentId: z.number().int().positive(), key: publicKey })
const selection = z.object({ route: stored.nullable(), fresh: z.boolean(), required: z.boolean() })
type Selection = z.infer<typeof selection>
async function preference(next?: Selection): Promise<Selection> {
  const db = await database()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('device', next === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('device')
      const request = next === undefined ? store.get(pref) : store.put(next, pref)
      tx.oncomplete = (): void => {
        try { resolve(next ?? (request.result === undefined ? { route: null, fresh: false, required: false } : selection.parse(request.result))) }
        catch { reject(new Error('Invalid route')) }
      }
      tx.onabort = (): void => reject(new Error('Storage unavailable'))
    })
  } finally { db.close() }
}
async function probe(route: AgentRoute): Promise<void> {
  await viaAgent(native, extensionInfo(), route, new URL(route.origin), {})
}
async function detect(): Promise<number> {
  const result = await native({ type: 'detect', origin: extensionInfo().portalOrigin })
  return z.object({ agentId: z.number().int().positive() }).parse(result).agentId
}
export type RouteStatus = 'direct' | 'detected' | 'active' | 'offline' | 'required' | 'managed' | 'managedOffline'

export const agentTransport = {
  async status(): Promise<RouteStatus> {
    const { route, required } = await preference()
    if (route) {
      try { await probe(route); return required ? 'managed' : 'active' } catch { return required ? 'managedOffline' : 'offline' }
    }
    if ((await chrome.storage.session.get('agentRequired')).agentRequired) return 'required'
    if (await chrome.permissions.contains(permission)) {
      try { await detect(); return 'detected' } catch { return 'direct' }
    }
    return 'direct'
  },
  async activate(disconnect: () => Promise<void>): Promise<void> {
    if (!await chrome.permissions.request(permission)) throw new Error('Permission required')
    // Chromium only exposes the newly granted API to newly loaded extension contexts.
    if (typeof chrome.runtime.sendNativeMessage !== 'function') throw new Error('Restart required')
    const origin = extensionInfo().portalOrigin
    const agentId = await detect()
    if (!origin.startsWith('https://')) throw new Error('HTTPS required')
    const response = await fetch(origin + '/api/v1/vault-security/extension/agent-key', { credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw new Error('Portal unavailable')
    const route = { origin, agentId, key: publicKey.parse(await response.json()) }
    await probe(route)
    const old = await preference()
    const switching = old.route?.origin !== origin || old.route.agentId !== agentId
    const required = old.required || !!(await chrome.storage.session.get('agentRequired')).agentRequired
    if (switching) await disconnect()
    await navigator.locks.request(lock, async () => {
      if (switching) await chromiumSession.clear()
      await preference({ route, required, fresh: switching || old.fresh })
      await chrome.storage.session.remove('agentRequired')
    })
  },
  async direct(disconnect: () => Promise<void>): Promise<void> {
    // Explicit recovery after an administrator lifts the policy while the agent is offline.
    // The API still enforces the current policy on a new authorization code.
    await disconnect()
    await navigator.locks.request(lock, async () => {
      if ((await preference()).required) await chrome.storage.session.set({ agentRequired: true })
      await chromiumSession.clear()
      await preference({ route: null, fresh: true, required: false })
    })
  },
  async fetch(this: void, input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const info = extensionInfo()
    const url = new URL(input instanceof Request ? input.url : input.toString())
    if (url.origin !== info.portalOrigin) throw new Error('Invalid origin')
    return navigator.locks.request(lock, async () => {
      const state = await preference()
      const { route } = state
      if (state.fresh && url.pathname !== '/' && !url.pathname.endsWith('/token')) {
        return Response.json({ code: 'EXTENSION_UNAUTHORIZED' }, { status: 401 })
      }
      let response: Response
      if (route) {
        try { response = await viaAgent(native, info, route, url, init) }
        catch (error) { await chrome.storage.session.set({ agentOffline: true }); throw error }
      } else response = await globalThis.fetch(input, init)
      if (response.ok && url.pathname.endsWith('/token') && state.fresh) await preference({ ...state, fresh: false })
      if (response.ok && route && url.pathname.endsWith('/capabilities')) {
        const caps = z.object({ features: z.object({ agentRequired: z.boolean().optional() }) }).parse(await response.clone().json())
        const required = caps.features.agentRequired === true
        if (state.required !== required) {
          await preference({ ...state, required })
          await chrome.storage.session.set({ agentRequired: required })
        }
      }
      if (response.status === 403) {
        const error = await response.clone().json().catch(() => null) as { code?: string } | null
        if (error?.code === 'EXTENSION_AGENT_REQUIRED') await chrome.storage.session.set({ agentRequired: true })
      }
      if (response.ok && url.pathname.endsWith('/token')) await chrome.storage.session.remove('agentRequired')
      return response
    })
  },
}
export type AgentTransport = typeof agentTransport

