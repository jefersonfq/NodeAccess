import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, createSSRApp, defineComponent, h, nextTick, ssrContextKey, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import DeviceReportView from './DeviceReportView.vue'
import PlatformDevicesView from '../PlatformDevicesView.vue'
import type { DeviceReport, DeviceReportRow } from '@/services/connected-devices.service'

const service = vi.hoisted(() => ({ report: vi.fn(), adminDisconnect: vi.fn(), adminForget: vi.fn(), platformSummary: vi.fn() }))
const dialog = vi.hoisted(() => ({ warning: vi.fn() }))
const message = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('@/services/connected-devices.service', () => ({
  connectedDevicesService: service,
  deviceLabel: (d: { label: string | null; browser: string | null; os: string | null }, unknown = '—') => d.label || [d.browser, d.os].filter(Boolean).join(' · ') || unknown,
  deviceReportCsv: () => 'csv',
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key), d: () => 'date' }) }))
vi.mock('naive-ui', () => ({ useDialog: () => dialog, useMessage: () => message,
  ...Object.fromEntries(['NAlert', 'NButton', 'NCard', 'NCheckbox', 'NDataTable', 'NInput', 'NPagination', 'NSelect', 'NSpin', 'NTag', 'NText'].map(name => [name,
    defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => () => h(name, attrs, [slots.default?.()]) })])) }))
interface HostNode { parent: HostNode | null; children: HostNode[] }
const node = (): HostNode => ({ parent: null, children: [] })
function mount<S>(component: Component) {
  const renderer = createRenderer<HostNode, HostNode>({ createElement: node, createText: node, createComment: node, setText: () => {}, setElementText: () => {}, patchProp: () => {},
    parentNode: n => n.parent, nextSibling: () => null, insert: (n, p) => { n.parent = p; p.children.push(n) }, remove: n => { if (n.parent) n.parent.children = n.parent.children.filter(c => c !== n) } })
  const app = renderer.createApp({ ...component, render: () => null }); app.provide(ssrContextKey, { modules: new Set() })
  const vm = app.mount(node()), state = (vm.$ as unknown as { setupState: S }).setupState
  return { state, unmount: () => app.unmount(), html: () => renderToString(createSSRApp({ ...component, setup: () => state })) }
}
const flush = async (): Promise<void> => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await nextTick() } }
const row: DeviceReportRow = { deviceId: 6, userId: 41, userName: 'Ana', userEmail: 'ana@example.test', browser: 'Firefox', os: 'Linux', label: null,
  firstSeenAt: '2026-12-18T00:00:00Z', lastSeenAt: '2026-12-20T00:00:00Z', lastIp: '203.0.113.2', lastAuthMethod: 'ldap', loginCount: 2, isNew: true, activeSessions: 2, extensions: 1 }
const report: DeviceReport = { summary: { usersWithDevices: 3, activeDevices: 5, newDevices: 2, usersWithManyDevices: 1 }, rows: [row], total: 1 }
interface ReportView { report: DeviceReport | null; error: boolean; onlyNew: boolean; search: string; searchReport(): void; act(r: DeviceReportRow, kind: 'disconnect' | 'forget'): void }

beforeEach(() => {
  vi.clearAllMocks()
  service.report.mockResolvedValue(report); service.adminDisconnect.mockResolvedValue(2); service.adminForget.mockResolvedValue(2)
  service.platformSummary.mockResolvedValue({ periodDays: 30, tenants: [{ tenantId: 7, tenantName: 'Acme', usersWithDevices: 3, activeDevices: 5, newDevices: 2, usersWithManyDevices: 1 }], newPerDay: [{ day: '2026-12-19', total: 2 }] })
})

describe('NA-0226 device report', () => {
  it('loads the summary and rows for the default 30-day period', async () => {
    const f = mount<ReportView>(DeviceReportView); await flush()
    expect(service.report).toHaveBeenCalledWith(expect.objectContaining({ periodDays: 30, onlyNew: false, page: 1, limit: 30 }))
    const html = await f.html()
    expect(html).toContain('device-report-card-active'); expect(html).toContain('>5<')
    f.unmount()
  })
  it('filters by new devices and search, resetting to the first page', async () => {
    const f = mount<ReportView>(DeviceReportView); await flush()
    f.state.onlyNew = true; f.state.search = '  ana  '; f.state.searchReport(); await flush()
    expect(service.report).toHaveBeenLastCalledWith(expect.objectContaining({ onlyNew: true, search: 'ana', page: 1 }))
    f.unmount()
  })
  it('disconnects or forgets a device only after confirmation and reloads', async () => {
    const f = mount<ReportView>(DeviceReportView); await flush()
    f.state.act(row, 'disconnect')
    expect(service.adminDisconnect).not.toHaveBeenCalled()
    await (dialog.warning.mock.calls[0][0] as { onPositiveClick(): Promise<void> }).onPositiveClick(); await flush()
    expect(service.adminDisconnect).toHaveBeenCalledWith(6); expect(message.success).toHaveBeenCalled()
    f.state.act(row, 'forget')
    service.adminForget.mockRejectedValueOnce(new Error('409'))
    await (dialog.warning.mock.calls[1][0] as { onPositiveClick(): Promise<void> }).onPositiveClick(); await flush()
    expect(service.adminForget).toHaveBeenCalledWith(6); expect(message.error).toHaveBeenCalled()
    expect(service.report.mock.calls.length).toBeGreaterThanOrEqual(3)
    f.unmount()
  })
  it('shows an error when the report fails', async () => {
    service.report.mockRejectedValueOnce(new Error('403'))
    const f = mount<ReportView>(DeviceReportView); await flush()
    expect(f.state.error).toBe(true); f.unmount()
  })
})

describe('NA-0226 platform devices', () => {
  it('shows numbers per tenant and totals only', async () => {
    const f = mount<{ summary: unknown }>(PlatformDevicesView); await flush()
    expect(service.platformSummary).toHaveBeenCalledWith(30)
    const html = await f.html()
    expect(html).toContain('platform-devices'); expect(html).not.toMatch(/203\.0\.113|ana@example/)
    f.unmount()
  })
})
