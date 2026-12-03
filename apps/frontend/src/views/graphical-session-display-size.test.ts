import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, defineComponent, h, nextTick, reactive, ssrContextKey, type Component } from 'vue'
import GraphicalSessionView from './GraphicalSessionView.vue'

// NA-0219 — the remote desktop is requested in CSS pixels at 96 dpi, whatever the browser zoom/HiDPI scale.
const route = reactive<{ params: Record<string, unknown>; query: Record<string, unknown> }>({ params: {}, query: {} })
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ push: vi.fn(() => Promise.resolve()) }) }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => reactive({ accessToken: 'a', refreshToken: 'r', user: { id: 1, tenantId: 1 } }) }))
vi.mock('@/services/host.service', () => ({ hostService: { get: vi.fn(() => Promise.reject(new Error('not used'))) } }))
vi.mock('@/services/auth-session.service', () => ({ handleExpiredSession: vi.fn() }))
vi.mock('naive-ui', () => ({ ...Object.fromEntries(['NAlert', 'NButton', 'NCard', 'NDescriptions', 'NDescriptionsItem', 'NForm', 'NFormItem', 'NInput',
  'NModal', 'NPopconfirm', 'NSpace', 'NSpin', 'NTag', 'NText', 'NTooltip'].map(name => [name,
  defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => () => h(name, attrs, slots.default?.()) })])) }))

interface HostNode { parent: HostNode | null; children: HostNode[] }
interface DisplayState {
  displayShellRef: unknown
  displayWidth: number
  displayHeight: number
  viewportWidth: number
  viewportHeight: number
  updateDisplaySize(): void
  currentInitialDisplayParams(): { width: number; height: number; dpi: number }
}
const node = (): HostNode => ({ parent: null, children: [] })
function mount(): { state: DisplayState; unmount: () => void } {
  const renderer = createRenderer<HostNode, HostNode>({ createElement: node, createText: node, createComment: node, setText: () => {}, setElementText: () => {}, patchProp: () => {},
    parentNode: n => n.parent, nextSibling: () => null, insert: (n, p) => { n.parent = p; p.children.push(n) }, remove: n => { if (n.parent) n.parent.children = n.parent.children.filter(c => c !== n) } })
  const app = renderer.createApp({ ...(GraphicalSessionView as Component), render: () => null }); app.provide(ssrContextKey, { modules: new Set() })
  const vm = app.mount(node())
  return { state: (vm.$ as unknown as { setupState: DisplayState }).setupState, unmount: () => app.unmount() }
}
const flush = async (): Promise<void> => { for (let i = 0; i < 6; i++) { await Promise.resolve(); await nextTick() } }
const shell = (width: number, height: number) => ({ getBoundingClientRect: () => ({ width, height, left: 0, top: 0, right: width, bottom: height }) })

beforeEach(() => {
  route.params = {}; route.query = {}
  const storage = new Map<string, string>()
  vi.stubGlobal('window', {
    devicePixelRatio: 2, innerWidth: 1414, innerHeight: 900,
    setTimeout: (fn: () => void) => globalThis.setTimeout(fn, 0), clearTimeout: (id: number) => globalThis.clearTimeout(id),
    localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) },
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })
  vi.stubGlobal('document', { fullscreenEnabled: true, fullscreenElement: null, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => globalThis.setTimeout(fn, 0))
})
afterEach(() => { vi.unstubAllGlobals() })

describe('NA-0219 graphical session display size', () => {
  it('measures the remote size in CSS pixels at 96 dpi on a 2x screen', async () => {
    const { state, unmount } = mount()
    await flush()
    state.displayShellRef = shell(1414, 556)
    state.updateDisplaySize()
    expect([state.viewportWidth, state.viewportHeight]).toEqual([1414, 556])
    expect([state.displayWidth, state.displayHeight]).toEqual([1414, 556])
    expect(state.currentInitialDisplayParams()).toEqual({ width: 1414, height: 700, dpi: 96 })
    unmount()
  })
})
