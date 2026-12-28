import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, type VNode } from 'vue'
import { control, flushScreen as flush, mountScreen as mount, renderPiece as render } from '@/test-support/mount-screen'
import messages from '@/locales/pt-BR.json'
import { applySeenNotices, markNoticeSeen, noticesReady, resetNotices, seenNotices } from '@/services/context-notices.service'
import { rowMenuOptions } from '@/components/ui/row-menu'
import ContextNotice from '@/components/ui/ContextNotice.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import HelpButton from '@/components/ui/HelpButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import RowMenu from '@/components/ui/RowMenu.vue'
import SecurityTopicLink from '@/components/ui/SecurityTopicLink.vue'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import DashboardView from './DashboardView.vue'
import BastionsView from './admin/BastionsView.vue'
import GroupsView from './admin/GroupsView.vue'

const mocks = vi.hoisted(() => ({
  push: vi.fn(), warning: vi.fn(), success: vi.fn(), error: vi.fn(), dialog: vi.fn(),
  groups: { listPaginated: vi.fn(), listInventoryAcl: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  bastions: { list: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  hosts: { list: vi.fn(), listQuickAccess: vi.fn(), listVisibleByIds: vi.fn(), getSidebarBootstrap: vi.fn(), listAssociatedLinksCatalog: vi.fn(), clear: vi.fn() },
  summary: vi.fn(), activate: vi.fn(), tabs: [] as Array<{ id: string; hostName: string }>,
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }), useRoute: () => ({ query: {} }) }))
vi.mock('@/services/app-events.service', () => ({ INVENTORY_ACL_CHANGED_EVENT: 'a', USER_ACL_MEMBERSHIP_CHANGED_EVENT: 'b', SESSION_PRESENCE_CHANGED_EVENT: 'c' }))
vi.mock('naive-ui', async () => (await import('@/test-support/mount-screen')).naiveStubs(['NAlert', 'NButton', 'NCard', 'NCheckbox', 'NDataTable', 'NDrawer', 'NDrawerContent', 'NDropdown', 'NEmpty', 'NForm', 'NFormItem', 'NInput', 'NInputNumber', 'NModal', 'NPagination', 'NPopconfirm', 'NSelect', 'NSpace', 'NSpin', 'NSwitch', 'NTag', 'NText', 'NTooltip', 'NRadioGroup', 'NRadioButton', 'NRadio', 'NDescriptions', 'NDescriptionsItem'], { message: mocks, dialog: { warning: mocks.dialog } }))
vi.mock('@/services/group.service', () => ({ groupService: mocks.groups }))
vi.mock('@/services/bastion.service', () => ({ bastionService: mocks.bastions }))
vi.mock('@/services/pem-key.service', () => ({ pemKeyService: { list: () => Promise.resolve({ data: [] }) } }))
vi.mock('@/services/host.service', () => ({ hostService: mocks.hosts }))
vi.mock('@/services/host-link.service', () => ({ hostLinkService: { listTemporary: () => Promise.resolve({ data: [] }) } }))
vi.mock('@/services/shared-session.service', () => ({ sharedSessionService: { list: () => Promise.resolve({ data: [] }) } }))
vi.mock('@/services/logs.service', () => ({ logsService: {} }))
vi.mock('@/services/inventory.service', () => ({ inventoryService: { list: () => Promise.resolve({ data: [] }) } }))
vi.mock('@/services/user-dashboard.service', () => ({ userDashboardService: { getSummary: mocks.summary } }))
vi.mock('@/services/terminal-layout.service', () => ({ resetTerminalLayout: vi.fn() }))
vi.mock('@/services/host-quick-access.service', () => ({ favoriteHostIds: ref([1]), recentHostIds: ref([1]), markHostAsRecent: vi.fn(), toggleFavoriteHost: vi.fn() }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isAdmin: true, user: { id: 1, tenantId: 7 } }) }))
vi.mock('@/stores/terminals', () => ({ useTerminalStore: () => ({ tabs: mocks.tabs, activate: mocks.activate, add: vi.fn() }) }))
vi.mock('@/components/QuickAccessHostCard.vue', () => ({ default: defineComponent({ props: ['host'], setup: (props: { host?: { name: string } }) => () => h('b', props.host?.name) }) }))
vi.mock('@/components/SkeletonTable.vue', () => ({ default: { render: () => null } }))

const group = { id: 3, name: 'NOC', description: null }
const bastion = { id: 5, name: 'ponte', ip: 'b.example.test', port: 22, sshUser: 'ops', authType: 'pem', pemKeySource: 'registered', sourceType: 'host', sourceHostId: 9, usage: { directHostCount: 1, inheritedHostCount: 0, groupCount: 2 } }
const summary = { activeSessions: 0, totalSessionsLast30Days: 4, uniqueHostsLast30Days: 1, totalSnippetExecutionsLast30Days: 0, totalSshTunnelsLast30Days: 0, sharedSessionsOwnedLast30Days: 0, sharedSessionsParticipatedLast30Days: 0,
  topHostsLast30Days: [{ hostId: 1, hostName: 'web', hostIp: 'x', accessCount: 2, lastAccessedAt: '2026-12-01T00:00:00Z', hostDeleted: false }], topSnippetsLast30Days: [{ snippetId: 1, snippetName: 'uptime', usageCount: 2 }], topSshTunnelsLast30Days: [],
  weeklyActivityLast4Weeks: [{ periodStart: '2026-12-01T00:00:00Z', periodEnd: '2026-12-08T00:00:00Z', sessions: 3, sharedSessions: 1 }] }

beforeEach(() => {
  vi.clearAllMocks(); resetNotices(); mocks.tabs.length = 0
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), open: vi.fn() })
  mocks.groups.listPaginated.mockResolvedValue({ data: { data: [group], total: 1, page: 1, limit: 20 } })
  mocks.groups.listInventoryAcl.mockResolvedValue({ data: [] }); mocks.groups.delete.mockResolvedValue({})
  mocks.bastions.list.mockResolvedValue({ data: [bastion] })
  mocks.hosts.list.mockResolvedValue({ data: { data: [] } }); mocks.hosts.listAssociatedLinksCatalog.mockResolvedValue({ data: [] })
  mocks.hosts.listQuickAccess.mockResolvedValue({ data: [{ host: { id: 1, name: 'web' }, lastAccessedAt: null, active: false }] })
  mocks.hosts.getSidebarBootstrap.mockResolvedValue({ data: { folders: [], summary: { all: 2 } } })
  mocks.summary.mockResolvedValue({ data: summary })
})

describe('standard pieces (NA-0234)', () => {
  it('row menu keeps destructive actions last, separated and in red', () => {
    const options = rowMenuOptions([{ key: 'delete', label: 'Excluir', danger: true }, { key: 'edit', label: 'Editar' }])
    expect(options.map((option) => option.key)).toEqual(['edit', 'danger-divider', 'delete'])
    expect((options[2].label as () => VNode)().props?.class).toBe('na-danger-text')
    expect(rowMenuOptions([{ key: 'edit', label: 'Editar' }])).toHaveLength(1)
  })
  it('renders header, help, menu, empty screen and state', async () => {
    const header = await render(PageHeader, { title: 'Grupos', description: 'Para que serve' }, { help: () => '?', actions: () => 'Novo' })
    expect(header).toMatch(/<h1[^>]*>Grupos<\/h1>/); expect(header).toContain('Para que serve'); expect(header).toContain('Novo')
    expect(await render(PageHeader, { title: 'Só título' })).not.toContain('<p')
    expect(await render(HelpButton, { title: 'Bastion' }, { default: () => 'texto' })).toContain('Ajuda: Bastion')
    expect(await render(RowMenu, { name: 'web', actions: [] })).toContain('<circle')
    expect(await render(EmptyState, { title: 'Nada', description: 'Explica' }, { default: () => 'Criar' })).toContain('Criar')
    expect(await render(EmptyState, { title: 'Nada' })).not.toContain('na-empty__action')
    expect(await render(StatusLabel, { tone: 'success' }, { default: () => 'Ativo' })).toContain('data-tone="success"')
  })
  it('shows a notice only after the account loads, and once per subject', async () => {
    expect(await render(ContextNotice, { topic: 'audit' })).not.toContain('Entendi')
    noticesReady.value = true
    const html = await render(ContextNotice, { topic: 'audit' })
    expect(html).toContain('Entendi'); expect(html).toContain('/security#security-audit')
    markNoticeSeen('audit'); markNoticeSeen('audit'); expect(seenNotices.value).toEqual(['audit'])
    expect(await render(ContextNotice, { topic: 'audit' })).not.toContain('Entendi')
    expect(await render(ContextNotice, { topic: 'credentials' })).toContain('Entendi')
    applySeenNotices(['credentials']); expect(await render(ContextNotice, { topic: 'credentials' })).not.toContain('Entendi')
    applySeenNotices(undefined); expect(seenNotices.value).toEqual([])
    expect(await render(SecurityTopicLink, { topic: 'credentials' })).toContain('/security#security-credentials')
  })
})

interface Table { columns: Array<{ key: string; render?: (row: unknown) => unknown }> }
const drawAll = (columns: Table['columns'], row: unknown): void => { for (const column of columns) if (column.render) expect(column.render(row)).toBeTruthy() }

describe('screens on the standard (NA-0234)', () => {
  it('Groups: list, menu, search, error and empty states', async () => {
    const f = mount<Table & { onGroupAction(key: string, g: unknown): void; accessDrawerGroup: unknown; showModal: boolean; search: string; groups: unknown[]; total: number; error: string | null; load(): Promise<void> }>(GroupsView); await flush()
    expect(await f.html()).toContain('Grupos'); drawAll(f.state.columns, group)
    f.state.onGroupAction('access', group); await flush(); expect(f.state.accessDrawerGroup).toEqual(group)
    f.state.onGroupAction('edit', group); expect(f.state.showModal).toBe(true)
    f.state.onGroupAction('delete', group); await (mocks.dialog.mock.calls[0][0] as { onPositiveClick(): Promise<void> }).onPositiveClick(); expect(mocks.groups.delete).toHaveBeenCalledWith(3)
    f.state.total = 60; expect(await f.html()).toContain('60')
    f.state.groups = []; f.state.total = 0; expect(await f.html()).toContain('Nenhum grupo ainda')
    f.state.search = 'zzz'; expect(await f.html()).not.toContain('Nenhum grupo ainda')
    mocks.groups.listPaginated.mockRejectedValueOnce(new Error('x')); await f.state.load(); expect(f.state.error).toContain('tente de novo')
    f.unmount()
  })
  it('Bastions: list, usage in words, menu and empty state', async () => {
    const f = mount<Table & { usageSummary(u: unknown): string; onBastionAction(key: string, b: unknown): void; bastionActions(b: unknown): Array<{ label: string }>; bastions: unknown[]; load(): Promise<void>; error: string | null }>(BastionsView); await flush()
    drawAll(f.state.columns, bastion); expect(await f.html()).toContain('Nenhum bastion ainda')
    expect(f.state.usageSummary(bastion.usage)).toBe('1 host direto · 2 grupos')
    f.state.onBastionAction('open', bastion); expect(mocks.push).toHaveBeenCalledWith({ name: 'host-dashboard', params: { hostId: 9 } })
    f.state.onBastionAction('open', { ...bastion, sourceHostId: null }); f.state.onBastionAction('delete', bastion); expect(mocks.dialog).toHaveBeenCalled()
    expect(f.state.bastionActions({ ...bastion, sourceHostId: null })).toHaveLength(2)
    mocks.bastions.list.mockRejectedValueOnce(new Error('x')); await f.state.load(); expect(f.state.error).toContain('tente de novo')
    f.unmount()
  })
  it('Home: resumes work, guides who is starting and returns to an open session', async () => {
    mocks.tabs.push({ id: 't1', hostName: 'web' })
    const f = mount<{ returnToSession(id: string): void; hostTotal: number | null; load(): Promise<void> }>(DashboardView); await flush()
    let html = await f.html()
    expect(html).toContain('Você tem 1 sessão aberta'); expect(html).toContain('Abertas agora'); expect(html).toContain('Seu uso nos últimos 30 dias'); expect(html).not.toContain('Comece por aqui')
    f.state.returnToSession('t1'); expect(mocks.activate).toHaveBeenCalledWith('t1')
    f.state.hostTotal = 0; html = await f.html(); expect(html).toContain('Comece por aqui'); expect(html).toContain('Ir para Hosts')
    mocks.summary.mockRejectedValueOnce(new Error('x')); await f.state.load(); expect(await f.html()).toContain('Tentar novamente')
    f.unmount()
  })
  it('Home: what was used most says when a host is gone; without use it says so', async () => {
    mocks.summary.mockResolvedValue({ data: { ...summary, topHostsLast30Days: [...summary.topHostsLast30Days, { ...summary.topHostsLast30Days[0], hostId: 2, hostName: 'antigo', hostDeleted: true }], topSshTunnelsLast30Days: [{ forwardingId: 1, label: 'Banco', hostName: 'web', usageCount: 7 }] } })
    const f = mount(DashboardView); await flush(); let html = await f.html()
    expect(html).toContain('antigo'); expect(html.match(/aria-disabled="true"/g)).toHaveLength(1); expect(html).toContain('Banco'); f.unmount()
    mocks.summary.mockResolvedValue({ data: { ...summary, topHostsLast30Days: [], topSnippetsLast30Days: [], weeklyActivityLast4Weeks: [] } })
    const quiet = mount(DashboardView); await flush(); html = await quiet.html(); expect(html).not.toContain('aria-disabled'); expect(html).not.toContain('uptime'); control('NButton', messages.userDashboard.viewHosts).press(); expect(mocks.push).toHaveBeenCalledWith({ name: 'hosts' }); quiet.unmount()
  })
  it('Home: the hosts that failed to load do not hide the rest', async () => {
    mocks.hosts.getSidebarBootstrap.mockRejectedValue(new Error('x')); mocks.hosts.listQuickAccess.mockRejectedValue(new Error('x'))
    const f = mount<{ hostTotal: number | null }>(DashboardView); await flush(); expect(f.state.hostTotal).toBeNull(); expect(await f.html()).not.toContain('Comece por aqui'); f.unmount()
  })
  it('Groups: the empty list creates the first one and an error can be tried again', async () => {
    mocks.groups.listPaginated.mockResolvedValue({ data: { data: [], total: 0, page: 1, limit: 20 } })
    const f = mount<{ showModal: boolean; error: string | null; load(): Promise<void> }>(GroupsView); await flush(); await f.html(); control('NButton', 'grupo').press(); expect(f.state.showModal).toBe(true)
    mocks.groups.listPaginated.mockRejectedValueOnce(new Error('x')); await f.state.load(); await f.html(); const calls = mocks.groups.listPaginated.mock.calls.length
    control('NButton', 'Tentar').press(); await flush(); expect(mocks.groups.listPaginated.mock.calls.length).toBeGreaterThan(calls); expect(f.state.error).toBeNull(); f.unmount()
  })
})
