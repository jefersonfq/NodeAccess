import { afterEach, expect, it, vi } from 'vitest'
import { agentTransport as transport } from './agent-transport'

const mock = vi.hoisted(() => ({
  open: vi.fn(), clear: vi.fn(), via: vi.fn(), origin: 'https://portal.example.test',
}))
vi.mock('./chromium', () => ({
  database: mock.open, chromiumSession: { clear: mock.clear },
  extensionInfo: () => ({ portalOrigin: mock.origin }),
}))
vi.mock('../core/agent-channel', async importOriginal => ({
  ...await importOriginal<typeof import('../core/agent-channel')>(), viaAgent: mock.via,
}))
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks() })

function setup() {
  let value: unknown
  const close = vi.fn()
  const store = {
    get: () => ({ result: value }),
    put: (next: unknown) => { value = next },
  }
  let aborted = false
  const transaction = () => {
    const tx = { objectStore: () => store, oncomplete: () => {}, onabort: () => {} }
    queueMicrotask(() => aborted ? tx.onabort() : tx.oncomplete())
    return tx
  }
  mock.open.mockResolvedValue({ transaction, close })
  const session = { get: vi.fn().mockResolvedValue({}), set: vi.fn(), remove: vi.fn() }
  const permissions = { contains: vi.fn().mockResolvedValue(true), request: vi.fn().mockResolvedValue(true) }
  const runtime = { sendNativeMessage: vi.fn().mockResolvedValue({ agentId: 12 }) }
  vi.stubGlobal('chrome', { storage: { session }, permissions, runtime })
  vi.stubGlobal('navigator', { locks: { request: (name: string, fn: () => unknown) => {
    expect(name).toBe('vault-transport')
    return fn()
  } } })
  const key = { kty: 'EC', crv: 'P-256', x: 'x'.repeat(43), y: 'y'.repeat(43) }
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(Response.json(key)))
  vi.stubGlobal('fetch', fetch)
  const disconnect = vi.fn().mockResolvedValue(undefined)
  return { close, store, session, runtime, permissions, fetch, disconnect, abort: () => { aborted = true } }
}

it('requires a new token after switching and never falls back when the native host fails', async () => {
  const { disconnect, session, fetch, runtime } = setup()
  expect(await transport.status()).toBe('detected')
  await transport.activate(disconnect)
  expect(runtime.sendNativeMessage).toHaveBeenCalledWith('com.nodeaccess.vault', { type: 'detect', origin: mock.origin })
  expect(fetch).toHaveBeenCalledWith(mock.origin + '/api/v1/vault-security/extension/agent-key',
    expect.objectContaining({ credentials: 'omit', redirect: 'error', cache: 'no-store' }))
  expect(await transport.status()).toBe('active')
  await transport.activate(disconnect)
  expect(disconnect).toHaveBeenCalledTimes(1)
  expect(mock.clear).toHaveBeenCalledTimes(1)
  const url = mock.origin + '/items'
  expect((await transport.fetch(new Request(url))).status).toBe(401)
  mock.via.mockResolvedValueOnce(Response.json({}))
  await transport.fetch(mock.origin + '/token')
  mock.via.mockRejectedValueOnce(new Error('offline'))
  await expect(transport.fetch(url)).rejects.toThrow('offline')
  expect(session.set).toHaveBeenCalledWith({ agentOffline: true })
  expect(fetch).toHaveBeenCalledTimes(2)
  mock.via.mockRejectedValueOnce(new Error('offline'))
  expect(await transport.status()).toBe('offline')
})

it('preserves enforced policy during recovery and refreshes it from capabilities', async () => {
  const { session, disconnect } = setup()
  session.get.mockResolvedValue({ agentRequired: true })
  expect(await transport.status()).toBe('required')
  await transport.activate(disconnect)
  expect(await transport.status()).toBe('managed')
  mock.via.mockRejectedValueOnce(new Error('offline'))
  expect(await transport.status()).toBe('managedOffline')
  mock.via.mockResolvedValueOnce(Response.json({}))
  await transport.fetch(mock.origin + '/token')
  for (const agentRequired of [false, true]) {
    mock.via.mockResolvedValueOnce(Response.json({ features: { agentRequired } }))
    await transport.fetch(mock.origin + '/capabilities')
    expect(session.set).toHaveBeenLastCalledWith({ agentRequired })
  }
  session.set.mockClear()
  await transport.direct(disconnect)
  expect(session.set).toHaveBeenCalledWith({ agentRequired: true })
  expect((await transport.fetch(mock.origin + '/items')).status).toBe(401)
})

it('propagates only explicit policy refusals and blocks other origins', async () => {
  const { fetch, session } = setup()
  await expect(transport.fetch('https://other.example.test')).rejects.toThrow('Invalid origin')
  expect(fetch).not.toHaveBeenCalled()
  fetch.mockResolvedValueOnce(new Response('invalid', { status: 403 }))
  await transport.fetch(mock.origin)
  expect(session.set).not.toHaveBeenCalled()
  fetch.mockResolvedValueOnce(Response.json({ code: 'EXTENSION_AGENT_REQUIRED' }, { status: 403 }))
  await transport.fetch(mock.origin)
  expect(session.set).toHaveBeenCalledWith({ agentRequired: true })
})

it('leaves the current session intact on permission, registration or portal failures', async () => {
  const { permissions, runtime, disconnect, fetch } = setup()
  permissions.contains.mockResolvedValue(false)
  expect(await transport.status()).toBe('direct')
  permissions.contains.mockResolvedValue(true)
  runtime.sendNativeMessage.mockResolvedValueOnce({ agentId: 0 })
  expect(await transport.status()).toBe('direct')
  permissions.request.mockResolvedValueOnce(false)
  await expect(transport.activate(disconnect)).rejects.toThrow('Permission required')
  fetch.mockResolvedValueOnce(new Response(null, { status: 503 }))
  await expect(transport.activate(disconnect)).rejects.toThrow('Portal unavailable')
  Reflect.deleteProperty(runtime, 'sendNativeMessage')
  await expect(transport.activate(disconnect)).rejects.toThrow('Restart required')
  expect(disconnect).not.toHaveBeenCalled()
})

it('closes the device database on corrupt records and aborted transactions', async () => {
  const { store, close, abort } = setup()
  store.put({ fresh: true })
  await expect(transport.status()).rejects.toThrow('Invalid route')
  abort()
  await expect(transport.status()).rejects.toThrow('Storage unavailable')
  expect(close).toHaveBeenCalledTimes(2)
})
