import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { control, flushScreen as flush, mountScreen as mount } from '@/test-support/mount-screen'
import messages from '@/locales/pt-BR.json'
import SetupTotpView from './SetupTotpView.vue'
import VerifyEmailOtpView from './VerifyEmailOtpView.vue'

const mocks = vi.hoisted(() => ({
  push: vi.fn(), complete: vi.fn(), requestEmailOtp: vi.fn(), verifyEmailOtp: vi.fn(), setupTotp: vi.fn(), confirmTotp: vi.fn(), auth: { tempToken: 'temp' },
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }), useRoute: () => ({ query: {} }) }))
vi.mock('naive-ui', async () => (await import('@/test-support/mount-screen')).naiveStubs(['NAlert', 'NButton', 'NCard', 'NForm', 'NFormItem', 'NInput', 'NSpace', 'NSpin', 'NStep', 'NSteps', 'NText'], { message: {}, dialog: {} }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ ...mocks.auth, completeLogin: mocks.complete }) }))
vi.mock('@/services/auth.service', () => ({ authService: mocks }))
vi.mock('@/services/api', () => ({ api: {}, default: {} }))

interface State { code: string; token: string; error: string | null; countdown: number; verify(): Promise<void>; confirm(): Promise<void>; sendOtp(): Promise<void> }
const session = { data: { accessToken: 'a', refreshToken: 'r' } }

beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); mocks.auth.tempToken = 'temp'
  mocks.requestEmailOtp.mockResolvedValue({}); mocks.verifyEmailOtp.mockResolvedValue(session); mocks.confirmTotp.mockResolvedValue(session); mocks.setupTotp.mockResolvedValue({ data: { qrCode: 'data:image/png;base64,AA==' } })
})
afterEach(() => { vi.useRealTimers() })

describe('code by e-mail', () => {
  it('sends the code on arrival, waits to send another and enters with six digits', async () => {
    const f = mount<State>(VerifyEmailOtpView); await flush(); expect(mocks.requestEmailOtp).toHaveBeenCalledWith('temp'); expect(f.state.countdown).toBe(60)
    vi.advanceTimersByTime(61_000); expect(f.state.countdown).toBe(0)
    f.state.code = '123'; await f.state.verify(); expect(f.state.error).toBe(messages.auth.verifyEmailOtp.codeLength); expect(mocks.verifyEmailOtp).not.toHaveBeenCalled()
    f.state.code = '123456'; await f.state.verify(); expect(mocks.complete).toHaveBeenCalledWith('a', 'r'); expect(mocks.push).toHaveBeenCalledTimes(1); f.unmount()
  })
  it('says what the server refused, and has its own text when there is none', async () => {
    const f = mount<State>(VerifyEmailOtpView); await flush(); f.state.code = '123456'
    mocks.verifyEmailOtp.mockRejectedValueOnce({ response: { data: { message: 'Código vencido' } } }); await f.state.verify(); expect(f.state.error).toBe('Código vencido'); await f.html(); expect(control('NAlert', 'Código vencido')).toBeTruthy()
    mocks.verifyEmailOtp.mockRejectedValueOnce(new Error('x')); await f.state.verify(); expect(f.state.error).toBe(messages.auth.verifyEmailOtp.invalidCode)
    mocks.requestEmailOtp.mockRejectedValueOnce(new Error('x')); await f.state.sendOtp(); expect(f.state.error).toBe(messages.auth.verifyEmailOtp.sendError); expect(mocks.complete).not.toHaveBeenCalled(); f.unmount()
  })
  it('without a login in progress goes back to the start', async () => {
    mocks.auth.tempToken = null; const f = mount(VerifyEmailOtpView); await flush(); expect(mocks.push).toHaveBeenCalledWith(expect.objectContaining({ name: 'login' })); expect(mocks.requestEmailOtp).not.toHaveBeenCalled(); f.unmount()
  })
})

describe('authenticator setup', () => {
  it('shows the QR code, checks the digits and enters', async () => {
    const f = mount<State>(SetupTotpView); await flush(); expect(await f.html()).toContain('data:image/png')
    f.state.token = '12'; await f.state.confirm(); expect(f.state.error).toBe(messages.auth.setupTotp.codeLength); expect(mocks.confirmTotp).not.toHaveBeenCalled()
    f.state.token = '123456'; mocks.confirmTotp.mockRejectedValueOnce(new Error('x')); await f.state.confirm(); expect(f.state.error).toBe(messages.auth.setupTotp.invalidCode); expect(mocks.complete).not.toHaveBeenCalled()
    await f.state.confirm(); expect(mocks.confirmTotp).toHaveBeenLastCalledWith({ token: '123456', setupToken: 'temp' }); expect(mocks.complete).toHaveBeenCalledWith('a', 'r'); f.unmount()
  })
  it('explains when the QR code does not come and when the login expired', async () => {
    mocks.setupTotp.mockRejectedValueOnce(new Error('x')); const f = mount<State>(SetupTotpView); await flush(); expect(f.state.error).toBe(messages.auth.setupTotp.qrError); f.unmount()
    mocks.auth.tempToken = null; const g = mount(SetupTotpView); await flush(); expect(mocks.push).toHaveBeenCalledWith(expect.objectContaining({ name: 'login' })); g.unmount()
  })
})
