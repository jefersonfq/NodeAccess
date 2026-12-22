import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { useTerminalPresence } from './useTerminalPresence'
import { sessionsService, type AccessMapOverview, type AccessMapSession } from '@/services/sessions.service'

vi.mock('@/services/sessions.service', () => ({
  sessionsService: { accessMap: vi.fn(), clearAccessMapCache: vi.fn() },
}))
const request = vi.mocked(sessionsService.accessMap)
let scope: ReturnType<typeof effectScope>
let documentStub: EventTarget & { visibilityState: string }
const makeSession = (id: number, userId: number): AccessMapSession => ({
  id, user: { id: userId, name: `User ${userId}`, email: 'demo@example.test', avatarUrl: null, avatarVersion: null },
  startedAt: '2026-12-03T12:00:00Z', lastSeenAt: '2026-12-03T12:00:00Z',
  durationSeconds: 0, connectionMethod: 'direct', accessType: 'authenticated',
  clientIp: null, agentRemoteIp: null, agentNameSnapshot: null,
})
function response(sessions = [makeSession(1, 1)], hostId = 10, tenantId = 1) {
  return { data: { hosts: [{ host: { id: hostId, tenantId }, sessions }] } as AccessMapOverview }
}
const flush = async () => { for (let index = 0; index < 6; index++) await Promise.resolve() }
function start(allowed = true) {
  const options = {
    hostId: ref<number | null>(10), tenantId: ref<number | undefined>(1),
    userId: ref<number | undefined>(1), allowed: ref(allowed), active: ref(true),
  }
  const presence = scope.run(() => useTerminalPresence(options))!
  return { options, presence }
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  scope = effectScope()
  documentStub = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  vi.stubGlobal('document', documentStub)
  request.mockResolvedValue(response())
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('terminal host presence', () => {
  it('loads initial presence silently, groups sessions and marks readiness', async () => {
    request.mockResolvedValue(response([makeSession(1, 1), makeSession(2, 2), makeSession(3, 2)]))
    const { presence } = start()
    expect(presence.loading.value).toBe(true)
    await flush()
    expect(presence.ready.value).toBe(true)
    expect(presence.people.value).toHaveLength(2)
    expect(presence.people.value[1].sessions).toHaveLength(2)
    expect(presence.notice.value).toEqual([])
  })
  it('announces a new person once, ignores additional sessions and expires the notice', async () => {
    const { presence } = start()
    await flush()
    request.mockResolvedValue(response([makeSession(1, 1), makeSession(2, 2)]))
    await vi.advanceTimersByTimeAsync(5000)
    expect(presence.notice.value.map(p => p.user.id)).toEqual([2])
    request.mockResolvedValue(response([makeSession(1, 1), makeSession(2, 2), makeSession(3, 2)]))
    await vi.advanceTimersByTimeAsync(6000)
    expect(presence.notice.value).toEqual([])
    expect(presence.people.value[1].sessions).toHaveLength(2)
  })
  it('silently removes departed users and allows announcing a later return', async () => {
    request.mockResolvedValue(response([makeSession(1, 1), makeSession(2, 2)]))
    const { presence } = start()
    await flush()
    request.mockResolvedValue(response())
    await presence.refresh()
    expect(presence.people.value).toHaveLength(1)
    expect(presence.notice.value).toEqual([])
    request.mockResolvedValue(response([makeSession(1, 1), makeSession(3, 2)]))
    await presence.refresh()
    expect(presence.notice.value).toHaveLength(1)
    presence.dismissNotice()
    expect(presence.notice.value).toEqual([])
  })
  it('does not announce the current user', async () => {
    request.mockResolvedValue(response([]))
    const { presence } = start()
    await flush()
    request.mockResolvedValue(response())
    await presence.refresh()
    expect(presence.notice.value).toEqual([])
  })
  it('distinguishes errors from empty and treats recovery as a silent snapshot', async () => {
    const { presence } = start()
    await flush()
    request.mockRejectedValueOnce(new Error('offline'))
    await presence.refresh()
    expect(presence.unavailable.value).toBe(true)
    expect(presence.ready.value).toBe(false)
    expect(presence.people.value).toEqual([])
    request.mockResolvedValue(response([makeSession(2, 2)]))
    await presence.refresh()
    expect(presence.unavailable.value).toBe(false)
    expect(presence.people.value).toHaveLength(1)
    expect(presence.notice.value).toEqual([])
    request.mockResolvedValue(response([]))
    await presence.refresh()
    expect(presence.ready.value).toBe(true)
    expect(presence.people.value).toEqual([])
  })
  it('does not request without permission and clears data immediately on revocation', async () => {
    const { presence, options } = start(false)
    expect(request).not.toHaveBeenCalled()
    options.allowed.value = true
    await flush()
    expect(presence.people.value).toHaveLength(1)
    options.allowed.value = false
    expect(presence.people.value).toEqual([])
    await vi.advanceTimersByTimeAsync(10000)
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('rejects a response from a previous tenant and serializes requests', async () => {
    let resolve!: (value: ReturnType<typeof response>) => void
    request.mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const { presence, options } = start()
    options.tenantId.value = 2
    await presence.refresh()
    expect(request).toHaveBeenCalledTimes(1)
    request.mockResolvedValue(response([makeSession(20, 20)], 10, 2))
    resolve(response([makeSession(1, 1)]))
    await flush()
    expect(request).toHaveBeenCalledTimes(2)
    expect(presence.people.value.map(p => p.user.id)).toEqual([20])
    expect(presence.notice.value).toEqual([])
  })
  it('filters mismatched tenants even when the server returns the same host id', async () => {
    request.mockResolvedValue(response([makeSession(2, 2)], 10, 9))
    const { presence } = start()
    await flush()
    expect(presence.people.value).toEqual([])
  })
  it('switches host silently and stops when no host remains', async () => {
    const { presence, options } = start()
    await flush()
    request.mockResolvedValue(response([makeSession(2, 2)], 11))
    options.hostId.value = 11
    expect(presence.people.value).toEqual([])
    await flush()
    expect(presence.people.value[0].user.id).toBe(2)
    expect(presence.notice.value).toEqual([])
    options.hostId.value = null
    await vi.advanceTimersByTimeAsync(10000)
    expect(request).toHaveBeenCalledTimes(2)
    expect(presence.people.value).toEqual([])
  })
  it('pauses while hidden or deactivated and resumes without catch-up notifications', async () => {
    const { presence, options } = start()
    await flush()
    documentStub.visibilityState = 'hidden'
    documentStub.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(10000)
    expect(request).toHaveBeenCalledTimes(1)
    request.mockResolvedValue(response([makeSession(2, 2)]))
    documentStub.visibilityState = 'visible'
    documentStub.dispatchEvent(new Event('visibilitychange'))
    await flush()
    expect(presence.notice.value).toEqual([])
    options.active.value = false
    await vi.advanceTimersByTimeAsync(10000)
    expect(request).toHaveBeenCalledTimes(2)
    options.active.value = true
    await flush()
    expect(request).toHaveBeenCalledTimes(3)
    expect(presence.notice.value).toEqual([])
  })
  it('ignores a late rejection after losing permission', async () => {
    let reject!: (reason: Error) => void
    request.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail }))
    const { presence, options } = start()
    options.allowed.value = false
    reject(new Error('late'))
    await flush()
    expect(presence.unavailable.value).toBe(false)
    expect(presence.people.value).toEqual([])
  })
  it('disposes timers/listeners and discards in-flight work after unmount', async () => {
    let resolve!: (value: ReturnType<typeof response>) => void
    request.mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const { presence } = start()
    scope.stop()
    resolve(response())
    await flush()
    documentStub.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(20000)
    expect(presence.people.value).toEqual([])
    expect(request).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
