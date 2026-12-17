import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import api from './api'
import { useAuthStore } from '@/stores/auth'

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(), logout: vi.fn(), logoutAll: vi.fn(), warning: vi.fn(), terminalClear: vi.fn(),
  cacheClear: vi.fn(), featureClear: vi.fn(), settingsClear: vi.fn(), integrationClear: vi.fn(),
  telemetry: vi.fn(), push: vi.fn(), recovery: vi.fn(),
  route: { value: { name: 'hosts', fullPath: '/hosts' } },
}))
vi.mock('@/services/auth.service', () => ({ authService: mocks }))
vi.mock('@/services/service-cache', () => ({ clearAllRegisteredCaches: mocks.cacheClear }))
vi.mock('naive-ui', () => ({ createDiscreteApi: () => ({ message: { warning: mocks.warning } }) }))
vi.mock('@/router', () => ({ default: { currentRoute: mocks.route, push: mocks.push } }))
vi.mock('@/plugins/i18n', () => ({ i18n: { global: { t: (key: string) => key } } }))
vi.mock('@/stores/terminals', () => ({ useTerminalStore: () => ({ clear: mocks.terminalClear }) }))
vi.mock('@/services/features.service', () => ({ featuresService: { clear: mocks.featureClear } }))
vi.mock('@/services/settings.service', () => ({ settingsService: { clear: mocks.settingsClear } }))
vi.mock('@/services/integration.service', () => ({ integrationService: { clear: mocks.integrationClear } }))
vi.mock('@/services/client-ux-telemetry.service', () => ({ recordClientUxEvent: mocks.telemetry }))
vi.mock('@/services/backend-recovery.service', async importOriginal => {
  const original = await importOriginal<typeof import('./backend-recovery.service')>()
  return { ...original, watchBackendRecovery: mocks.recovery }
})

function storage() {
  const values = new Map<string, string>()
  return { getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) } }
}
function token(marker: string) {
  return `header.${btoa(JSON.stringify({ sub: '1', tenantId: 7, role: 'user', marker }))}.signature`
}
function unauthorized(config: InternalAxiosRequestConfig): AxiosError {
  return new AxiosError('Synthetic unauthorized response', AxiosError.ERR_BAD_REQUEST, config, undefined,
    { data: {}, status: 401, statusText: 'Unauthorized', headers: {}, config })
}
function delayedUnauthorized() {
  let rejectResponse: (error: AxiosError) => void = () => { throw new Error('Adapter not started') }
  let receivedConfig: InternalAxiosRequestConfig
  let signalStarted: () => void = () => {}
  const started = new Promise<void>(resolve => { signalStarted = resolve })
  const adapter: AxiosAdapter = config => new Promise<AxiosResponse>((_resolve, reject) => {
    receivedConfig = config; rejectResponse = reject; signalStarted()
  })
  return { adapter, started, reject: () => rejectResponse(unauthorized(receivedConfig)) }
}
let clock = Date.UTC(2026, 11, 15)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers(); clock += 10_000; vi.setSystemTime(clock)
  vi.stubGlobal('localStorage', storage()); vi.stubGlobal('sessionStorage', storage())
  vi.stubGlobal('window', { dispatchEvent: vi.fn(), setTimeout })
  localStorage.setItem('na_access_token', token('initial'))
  localStorage.setItem('na_refresh_token', 'synthetic-refresh')
  mocks.route.value = { name: 'hosts', fullPath: '/hosts' }
  mocks.logout.mockResolvedValue(undefined); mocks.push.mockResolvedValue(undefined)
  mocks.refresh.mockResolvedValue({ data: { accessToken: token('renewed') } })
  setActivePinia(createPinia())
})
afterEach(async () => {
  await vi.runOnlyPendingTimersAsync()
  vi.useRealTimers(); vi.unstubAllGlobals()
})

describe('responses arriving after voluntary logout', () => {
  it.each(['/hosts', '/auth/refresh'])('rejects late401 from %s without announcing a new expiration', async url => {
    const auth = useAuthStore(), pending = delayedUnauthorized()
    const request = api.request({ url, method: url === '/auth/refresh' ? 'post' : 'get', adapter: pending.adapter }).catch((error: unknown) => error)
    await pending.started
    await auth.logout()
    expect(auth.accessToken).toBeNull(); expect(auth.refreshToken).toBeNull()
    mocks.route.value = { name: 'login', fullPath: '/auth/login' }
    pending.reject()
    expect(await request).toMatchObject({ response: { status: 401 } })
    expect(mocks.warning).not.toHaveBeenCalled()
    expect(mocks.telemetry).not.toHaveBeenCalled()
    expect(mocks.terminalClear).not.toHaveBeenCalled()
    expect(mocks.refresh).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('preserves best-effort logout failure semantics without a misleading late401 warning', async () => {
    const auth = useAuthStore(), pending = delayedUnauthorized()
    const request = api.get('/hosts', { adapter: pending.adapter }).catch((error: unknown) => error)
    await pending.started
    mocks.logout.mockRejectedValueOnce({ response: { status: 503 } })
    await auth.logout()
    expect(mocks.logout).toHaveBeenCalledWith('synthetic-refresh')
    expect(localStorage.getItem('na_access_token')).toBeNull()
    expect(localStorage.getItem('na_refresh_token')).toBeNull()
    pending.reject()
    expect(await request).toMatchObject({ response: { status: 401 } })
    expect(mocks.warning).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('still warns and clears a genuinely expired active session when refresh is rejected', async () => {
    const auth = useAuthStore()
    mocks.refresh.mockRejectedValueOnce({ response: { status: 401 } })
    await expect(api.get('/hosts', { adapter: config => Promise.reject(unauthorized(config)) })).rejects.toMatchObject({ response: { status: 401 } })
    expect(mocks.refresh).toHaveBeenCalledWith('synthetic-refresh')
    expect(auth.accessToken).toBeNull(); expect(auth.refreshToken).toBeNull()
    expect(mocks.warning).toHaveBeenCalledExactlyOnceWith('auth.sessionExpired')
    expect(mocks.terminalClear).toHaveBeenCalledOnce()
    expect(mocks.push).toHaveBeenCalledWith({ name: 'login', query: { reason: 'expired', context: 'app', redirect: '/hosts' } })
  })

  it('refreshes and retries an active session without an expiration warning', async () => {
    let calls = 0
    const adapter: AxiosAdapter = config => {
      if (++calls === 1) return Promise.reject(unauthorized(config))
      expect(config.headers.Authorization).toBe(`Bearer ${token('renewed')}`)
      return Promise.resolve({ data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config })
    }
    expect((await api.get('/hosts', { adapter })).data).toEqual({ ok: true })
    expect(calls).toBe(2)
    expect(mocks.refresh).toHaveBeenCalledWith('synthetic-refresh')
    expect(mocks.warning).not.toHaveBeenCalled()
    expect(useAuthStore().accessToken).toBe(token('renewed'))
  })

  it('expires a live session when the refresh HTTP request itself receives401', async () => {
    const auth = useAuthStore()
    await expect(api.post('/auth/refresh', { refreshToken: auth.refreshToken }, {
      adapter: config => Promise.reject(unauthorized(config)),
    })).rejects.toMatchObject({ response: { status: 401 } })
    expect(mocks.warning).toHaveBeenCalledExactlyOnceWith('auth.sessionExpired')
    expect(mocks.terminalClear).toHaveBeenCalledOnce()
    expect(auth.accessToken).toBeNull(); expect(auth.refreshToken).toBeNull()
    expect(mocks.refresh).not.toHaveBeenCalled()
    expect(mocks.push).toHaveBeenCalledWith({ name: 'login', query: { reason: 'expired', context: 'app', redirect: '/hosts' } })
  })

  it('still expires a session with an access token but no refresh token', async () => {
    localStorage.removeItem('na_refresh_token')
    const auth = useAuthStore()
    expect(auth.accessToken).toBe(token('initial')); expect(auth.refreshToken).toBeNull()
    await expect(api.get('/hosts', { adapter: config => Promise.reject(unauthorized(config)) })).rejects.toMatchObject({ response: { status: 401 } })
    expect(mocks.warning).toHaveBeenCalledExactlyOnceWith('auth.sessionExpired')
    expect(mocks.terminalClear).toHaveBeenCalledOnce()
    expect(auth.accessToken).toBeNull()
    expect(mocks.refresh).not.toHaveBeenCalled()
  })

  it('renews and retries when only a refresh token remains', async () => {
    localStorage.removeItem('na_access_token')
    const auth = useAuthStore()
    expect(auth.accessToken).toBeNull(); expect(auth.refreshToken).toBe('synthetic-refresh')
    let calls = 0
    const adapter: AxiosAdapter = config => {
      if (++calls === 1) return Promise.reject(unauthorized(config))
      expect(config.headers.Authorization).toBe(`Bearer ${token('renewed')}`)
      return Promise.resolve({ data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config })
    }
    expect((await api.get('/hosts', { adapter })).data).toEqual({ ok: true })
    expect(calls).toBe(2)
    expect(mocks.refresh).toHaveBeenCalledWith('synthetic-refresh')
    expect(auth.accessToken).toBe(token('renewed'))
    expect(mocks.warning).not.toHaveBeenCalled()
    expect(mocks.terminalClear).not.toHaveBeenCalled()
  })

  it.each([
    ['HTTP503', { response: { status: 503 } }],
    ['network failure', { code: 'ERR_NETWORK', message: 'Synthetic network error' }],
  ])('preserves the active session and recovery watcher when refresh has %s', async (_name, transient) => {
    const auth = useAuthStore()
    mocks.refresh.mockRejectedValueOnce(transient)
    await expect(api.get('/hosts', { adapter: config => Promise.reject(unauthorized(config)) })).rejects.toEqual(transient)
    expect(auth.accessToken).toBe(token('initial'))
    expect(auth.refreshToken).toBe('synthetic-refresh')
    expect(mocks.recovery).toHaveBeenCalledOnce()
    expect(mocks.warning).not.toHaveBeenCalled()
    expect(mocks.terminalClear).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
