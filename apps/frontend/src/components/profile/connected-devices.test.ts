import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, createSSRApp, defineComponent, h, nextTick, ssrContextKey, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ConnectedDevices from './ConnectedDevices.vue'
import NewDeviceAlert from './NewDeviceAlert.vue'
import DevicePolicyCard from '../integrations/DevicePolicyCard.vue'
import type { ConnectedDevice, MyDevices } from '@/services/connected-devices.service'

const service = vi.hoisted(() => ({
  mine: vi.fn(), alerts: vi.fn(), revokeSession: vi.fn(), revokeOthers: vi.fn(), rename: vi.fn(), acknowledge: vi.fn(), forget: vi.fn(),
  policy: vi.fn(), savePolicy: vi.fn(),
}))
const dialog = vi.hoisted(() => ({ warning: vi.fn() }))
const message = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const routeState = vi.hoisted(() => ({ name: 'hosts' }))
const router = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('@/services/connected-devices.service', () => ({
  connectedDevicesService: service,
  deviceLabel: (d: { label: string | null; browser: string | null; os: string | null }, unknown = '—') => d.label || [d.browser, d.os].filter(Boolean).join(' · ') || unknown,
  deviceReportCsv: () => 'csv',
}))
vi.mock('vue-router', () => ({ useRoute: () => routeState, useRouter: () => router }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key), d: () => 'date' }) }))
vi.mock('naive-ui', () => ({ useDialog: () => dialog, useMessage: () => message,
  ...Object.fromEntries(['NAlert', 'NButton', 'NEmpty', 'NInput', 'NSpin', 'NTag', 'NTooltip', 'NFormItem', 'NInputNumber', 'NSwitch', 'NText'].map(name => [name,
    defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => () => h(name, attrs, [slots.trigger?.(), slots.default?.()]) })])) }))
interface HostNode { parent: HostNode | null; children: HostNode[] }
const node = (): HostNode => ({ parent: null, children: [] })
function mount<S>(component: Component, props: Record<string, unknown> = {}) {
  const renderer = createRenderer<HostNode, HostNode>({ createElement: node, createText: node, createComment: node, setText: () => {}, setElementText: () => {}, patchProp: () => {},
    parentNode: n => n.parent, nextSibling: () => null, insert: (n, p) => { n.parent = p; p.children.push(n) }, remove: n => { if (n.parent) n.parent.children = n.parent.children.filter(c => c !== n) } })
  const app = renderer.createApp({ ...component, render: () => null }, props); app.provide(ssrContextKey, { modules: new Set() })
  const vm = app.mount(node()), state = (vm.$ as unknown as { setupState: S }).setupState
  return { state, unmount: () => app.unmount(), html: () => renderToString(createSSRApp({ ...component, setup: () => state }, props)) }
}
const flush = async (): Promise<void> => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await nextTick() } }
const accept = async (): Promise<void> => { (dialog.warning.mock.calls.at(-1)![0] as { onPositiveClick(): void }).onPositiveClick(); await flush() }

const device = (id: number, over: Partial<ConnectedDevice> = {}): ConnectedDevice => ({
  id, label: null, browser: 'Chrome', os: 'Windows', firstSeenAt: '2026-12-01T10:00:00Z', lastSeenAt: '2026-12-20T10:00:00Z',
  firstIp: '203.0.113.1', lastIp: '203.0.113.2', lastAuthMethod: 'local', loginCount: 3, current: false, ...over,
})
const session = (ref: string, deviceId: number | null, current = false) => ({ ref, authMethod: 'local', ip: '203.0.113.9', lastIp: '198.51.100.4', userAgent: 'Mozilla/5.0 Firefox/120.0 (X11; Linux)', createdAt: 1, lastSeenAt: 2, current, deviceId })
const a = 'a'.repeat(32), b = 'b'.repeat(32), c = 'c'.repeat(32), e = 'e'.repeat(32)
const mine: MyDevices = {
  currentDeviceId: 5,
  devices: [
    { ...device(5, { current: true }), sessions: [session(a, 5, true)] },
    { ...device(6, { label: 'Notebook', browser: 'Firefox', os: 'Linux' }), sessions: [session(b, 6), session(e, 6)] },
    { ...device(7, { browser: 'Safari', os: 'iOS' }), sessions: [] },
  ],
  otherSessions: [session(c, null)],
}
interface DevicesView { failed: boolean; disconnectDevice(d: MyDevices['devices'][number]): void; disconnectSession(s: ReturnType<typeof session>): void; disconnectOthers(): void; forget(d: ConnectedDevice): void; startRename(d: ConnectedDevice): void; saveRename(d: ConnectedDevice): Promise<void>; editLabel: string }

beforeEach(() => {
  vi.clearAllMocks(); routeState.name = 'hosts'
  service.mine.mockResolvedValue(mine); service.revokeSession.mockResolvedValue({}); service.revokeOthers.mockResolvedValue(2)
  service.rename.mockResolvedValue({}); service.forget.mockResolvedValue(1); service.acknowledge.mockResolvedValue({})
  service.alerts.mockResolvedValue([device(6, { label: null, browser: 'Firefox', os: 'Linux' })])
  service.policy.mockResolvedValue({ retentionDays: 90, newDeviceAlertEnabled: true })
  service.savePolicy.mockImplementation((policy: unknown) => Promise.resolve(policy))
})

describe('NA-0226 connected devices in the profile', () => {
  it('lists devices with name, current tag, active sessions and the actions allowed for each', async () => {
    const f = mount<DevicesView>(ConnectedDevices); await flush()
    const html = await f.html()
    expect(html).toContain('Chrome · Windows'); expect(html).toContain('Notebook'); expect(html).toContain('Safari · iOS')
    expect(html).toContain('profile.devices.current')
    expect(html).not.toContain('connected-device-disconnect-5'); expect(html).not.toContain('connected-device-forget-5')
    expect(html).toContain('connected-device-disconnect-6'); expect(html).toContain('connected-device-forget-6')
    expect(html).not.toContain('connected-device-disconnect-7'); expect(html).toContain('connected-device-forget-7')
    expect(html).toContain(`connected-session-disconnect-${c}`)
    expect(html).toContain('profile.devices.noSession')
    f.unmount()
  })
  it('disconnecting a device ends each of its sessions after confirmation', async () => {
    const f = mount<DevicesView>(ConnectedDevices); await flush()
    f.state.disconnectDevice(mine.devices[1])
    expect(service.revokeSession).not.toHaveBeenCalled()
    expect((dialog.warning.mock.calls[0][0] as { content: string }).content).toContain('Notebook')
    await accept()
    expect(service.revokeSession.mock.calls.map((call: unknown[]) => call[0] as string)).toEqual([b, e])
    expect(message.success).toHaveBeenCalled(); expect(service.mine).toHaveBeenCalledTimes(2)
    f.unmount()
  })
  it('disconnects a single unrecognised session, the other devices, and forgets a device', async () => {
    const f = mount<DevicesView>(ConnectedDevices); await flush()
    f.state.disconnectSession(mine.otherSessions[0]); await accept()
    expect(service.revokeSession).toHaveBeenCalledWith(c)
    f.state.disconnectOthers(); await accept()
    expect(service.revokeOthers).toHaveBeenCalled()
    f.state.forget(mine.devices[2]); await accept()
    expect(service.forget).toHaveBeenCalledWith(7)
    service.forget.mockRejectedValueOnce(new Error('409'))
    f.state.forget(mine.devices[2]); await accept()
    expect(message.error).toHaveBeenCalled()
    f.unmount()
  })
  it('renames with a trimmed label and clears it when empty', async () => {
    const f = mount<DevicesView>(ConnectedDevices); await flush()
    f.state.startRename(mine.devices[1]); expect(f.state.editLabel).toBe('Notebook')
    f.state.editLabel = '  Casa  '; await f.state.saveRename(mine.devices[1])
    expect(service.rename).toHaveBeenCalledWith(6, 'Casa')
    f.state.startRename(mine.devices[1]); f.state.editLabel = '   '; await f.state.saveRename(mine.devices[1])
    expect(service.rename).toHaveBeenLastCalledWith(6, null)
    f.unmount()
  })
  it('shows load errors and the empty state', async () => {
    service.mine.mockRejectedValueOnce(new Error('down'))
    const f = mount<DevicesView>(ConnectedDevices); await flush()
    expect(f.state.failed).toBe(true); expect(await f.html()).toContain('profile.devices.loadError'); f.unmount()
    service.mine.mockResolvedValueOnce({ currentDeviceId: null, devices: [], otherSessions: [] })
    const g = mount<DevicesView>(ConnectedDevices); await flush()
    expect(await g.html()).toContain('profile.devices.empty'); g.unmount()
  })
})

interface AlertView { visible: boolean; itWasMe(): Promise<void>; itWasNotMe(): Promise<void>; dismissed: boolean }
describe('NA-0226 new-device alert', () => {
  it('shows the oldest pending alert and acknowledges it with "It was me"', async () => {
    const f = mount<AlertView>(NewDeviceAlert); await flush()
    expect(f.state.visible).toBe(true)
    const html = await f.html()
    expect(html).toContain('new-device-alert'); expect(html).toContain('Firefox · Linux'); expect(html).toContain('203.0.113.1')
    await f.state.itWasMe()
    expect(service.acknowledge).toHaveBeenCalledWith(6); expect(f.state.visible).toBe(false)
    f.unmount()
  })
  it('"It wasn\'t me" forgets the device and opens the profile', async () => {
    const f = mount<AlertView>(NewDeviceAlert); await flush()
    await f.state.itWasNotMe()
    expect(service.forget).toHaveBeenCalledWith(6); expect(router.push).toHaveBeenCalledWith({ name: 'profile' })
    f.unmount()
  })
  it('stays hidden on terminal pages, without alerts and when the request fails', async () => {
    routeState.name = 'terminal'
    const f = mount<AlertView>(NewDeviceAlert); await flush()
    expect(f.state.visible).toBe(false); expect(await f.html()).not.toContain('new-device-alert'); f.unmount()
    routeState.name = 'hosts'; service.alerts.mockRejectedValueOnce(new Error('down'))
    const g = mount<AlertView>(NewDeviceAlert); await flush()
    expect(g.state.visible).toBe(false); g.unmount()
  })
})

interface PolicyView { retentionDays: number | null; alertEnabled: boolean; save(): Promise<void> }
describe('NA-0226 device policy card', () => {
  it('loads, validates the 7–730 range and saves', async () => {
    const f = mount<PolicyView>(DevicePolicyCard); await flush()
    expect(f.state.retentionDays).toBe(90); expect(f.state.alertEnabled).toBe(true)
    f.state.retentionDays = 6; await f.state.save()
    expect(service.savePolicy).not.toHaveBeenCalled(); expect(message.error).toHaveBeenCalled()
    f.state.retentionDays = 30; f.state.alertEnabled = false; await f.state.save()
    expect(service.savePolicy).toHaveBeenCalledWith({ retentionDays: 30, newDeviceAlertEnabled: false })
    expect(message.success).toHaveBeenCalled()
    f.unmount()
  })
})
