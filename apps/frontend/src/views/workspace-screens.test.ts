import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref, type Component } from 'vue'
import messages from '@/locales/pt-BR.json'
import { control, flushScreen as flush, mountScreen as mount, renderPiece } from '@/test-support/mount-screen'
import AgentHelp from '@/components/AgentHelp.vue'
import AgentOperationsPanel from '@/components/AgentOperationsPanel.vue'
import FileIcon from '@/components/files/FileIcon.vue'
import FileManager from '@/components/FileManager.vue'
import LinkHelp from '@/components/links/LinkHelp.vue'
import SnippetCard from '@/components/snippets/SnippetCard.vue'
import SnippetHelp from '@/components/snippets/SnippetHelp.vue'
import SnippetTransfer from '@/components/snippets/SnippetTransfer.vue'
import TunnelHelp from '@/components/tunnels/TunnelHelp.vue'
import LoadProblem from '@/components/ui/LoadProblem.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import AgentsView from './AgentsView.vue'
import FileManagerView from './FileManagerView.vue'
import ForwardingsView from './ForwardingsView.vue'
import LinksView from './LinksView.vue'
import SnippetsView from './SnippetsView.vue'

const mocks = vi.hoisted(() => ({
  push: vi.fn(), success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dialog: vi.fn(), copied: vi.fn(), listen: vi.fn(), unlisten: vi.fn(),
  forwardings: { listAll: vi.fn(), list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), delete: vi.fn() },
  tunnels: { list: vi.fn(), create: vi.fn(), remove: vi.fn(), close: vi.fn(), test: vi.fn() },
  hosts: { list: vi.fn(), listVisibleByIds: vi.fn(), listAssociatedLinksCatalog: vi.fn(), testConnection: vi.fn() },
  hostLinks: { listTemporary: vi.fn(), revoke: vi.fn() }, shared: { list: vi.fn(), revoke: vi.fn() }, logs: { listAdmin: vi.fn() },
  snippets: { list: vi.fn(), remove: vi.fn(), create: vi.fn(), update: vi.fn() }, groups: { list: vi.fn(), remove: vi.fn(), create: vi.fn(), update: vi.fn() },
  agents: { list: vi.fn(), downloads: vi.fn(), impact: vi.fn(), revoke: vi.fn(), permanentDelete: vi.fn(), setDefault: vi.fn(), reactivate: vi.fn(), history: vi.fn(), setMaintenance: vi.fn(), rotateToken: vi.fn(), configurePool: vi.fn() },
  sftp: { ping: vi.fn(), list: vi.fn(), mkdir: vi.fn(), touch: vi.fn(), rename: vi.fn(), delete: vi.fn() },
  tabs: [] as Array<{ hostId: number; hostName: string; sessionId: number }>, channel: false, licensed: true,
}))
vi.mock('naive-ui', async () => (await import('@/test-support/mount-screen')).naiveStubs(
  ['NAlert', 'NButton', 'NCard', 'NCheckbox', 'NDescriptions', 'NDescriptionsItem', 'NDrawer', 'NDrawerContent', 'NDropdown', 'NEmpty', 'NInput', 'NInputNumber', 'NModal', 'NPagination', 'NProgress', 'NSelect', 'NSpace', 'NSpin', 'NSwitch', 'NTag', 'NText', 'NTooltip', 'NTree'],
  { message: mocks, dialog: { warning: mocks.dialog } },
))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }), useRoute: () => ({ query: {}, params: { hostId: '1' } }), onBeforeRouteLeave: vi.fn() }))
vi.mock('@/services/portForwarding.service', () => ({ portForwardingService: mocks.forwardings }))
vi.mock('@/services/tunnel.service', () => ({ tunnelService: mocks.tunnels }))
vi.mock('@/services/webAccess.service', () => ({ webAccessService: {} }))
vi.mock('@/services/host.service', () => ({ hostService: mocks.hosts }))
vi.mock('@/services/host-link.service', () => ({ hostLinkService: mocks.hostLinks }))
vi.mock('@/services/shared-session.service', () => ({ sharedSessionService: mocks.shared }))
vi.mock('@/services/logs.service', () => ({ logsService: mocks.logs }))
vi.mock('@/services/secret.service', () => ({ secretService: { list: () => Promise.resolve({ data: [] }) } }))
vi.mock('@/services/agent.service', () => ({ agentService: mocks.agents }))
vi.mock('@/services/snippet.service', async (original) => ({ ...await original<object>(), snippetService: mocks.snippets, snippetGroupService: mocks.groups }))
vi.mock('@/services/snippet-view-preferences.service', () => ({ snippetPageView: ref('flat'), setSnippetPageView: vi.fn() }))
vi.mock('@/services/features.service', () => ({ featuresService: { get: () => Promise.resolve({ agentsLicensed: mocks.licensed, snippetsLicensed: mocks.licensed, portForwardingLicensed: mocks.licensed, secretsLicensed: true }) } }))
vi.mock('@/services/sftp.service', () => ({ sftpService: mocks.sftp, getSftpErrorMessage: () => 'falha' }))
vi.mock('@/services/terminal-sftp-channel.service', () => ({ hasTerminalSftpChannel: () => mocks.channel, homeViaTerminalSftp: vi.fn(), listViaTerminalSftp: vi.fn() }))
vi.mock('@/services/terminal-sftp-download.service', () => ({ downloadViaTerminalSftp: vi.fn() }))
vi.mock('@/services/terminal-layout.service', () => ({ resetTerminalLayout: vi.fn() }))
vi.mock('@/composables/useTunnelPresence', () => ({ useTunnelPresence: () => ({ tunnels: ref(null), unavailable: ref(false), refresh: vi.fn() }), uniqueTunnels: <T>(rows: T[]) => rows }))
vi.mock('@/services/backend-recovery.service', () => ({ BACKEND_RECOVERED_EVENT: 'nodeaccess:backend-recovered' }))
vi.mock('@/services/api', () => ({ api: {}, default: {} }))
vi.mock('@/composables/usePlatform', () => ({ usePlatform: () => ({ shortcuts: { refresh: 'F5', upload: 'U' } }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isAdmin: true, canManageHosts: true, user: { id: 1, tenantId: 7, role: 'admin', canManageHosts: true } }) }))
vi.mock('@/stores/terminals', () => ({ useTerminalStore: () => ({ tabs: mocks.tabs }) }))
const quiet = vi.hoisted(() => (): { default: object } => ({ default: { render: () => null } }))
vi.mock('@/components/manual/ManualLink.vue', quiet)
vi.mock('@/components/TunnelLocalPublish.vue', quiet)
vi.mock('@/components/TunnelDeleteDialog.vue', quiet)
vi.mock('@/components/snippets/SnippetCommandEditor.vue', quiet)
vi.mock('@/components/AgentConnectionStatus.vue', quiet)
vi.mock('@/components/SftpTransferModal.vue', quiet)
vi.mock('@/components/SftpUploadQueue.vue', quiet)
vi.mock('@/components/FileUtilitiesModal.vue', quiet)
vi.mock('@/components/FileEditorModal.vue', quiet)

const now = '2026-12-01T10:00:00Z', future = '2099-01-01T00:00:00Z'
const ana = { id: 1, name: 'Ana', email: 'ana@example.test' }
const forwarding = { id: 1, hostId: 1, hostName: 'web', hostIp: 'web.example.test', description: 'Banco', localPort: 5432, remoteHost: '10.0.0.2', remotePort: 5432, bindAddress: '127.0.0.1', autoStart: false, webEnabled: true, webProtocol: 'http', hostConnectionMode: 'AUTO' }
const tunnel = { id: 't1', hostId: 1, hostName: 'web', localPort: 5432, requestedLocalPort: 5432, assignedLocalPort: 5432, bindAddress: '127.0.0.1', usedPortFallback: false, remoteHost: '10.0.0.2', remotePort: 5432, connectionMethod: 'direct', createdAt: now }
const snippet = { id: 1, name: 'Disco', command: 'df -h', description: 'Uso', scope: 'TEAM', groupId: 10, group: { id: 10, name: 'Operação', scope: 'TEAM' }, createdBy: ana, createdAt: now, updatedAt: now }
const group = { id: 10, name: 'Operação', description: null, scope: 'TEAM', createdById: 1, createdAt: now, updatedAt: now }
const agent = { id: 1, name: 'Notebook', active: true, isDefault: false, revokedAt: null, lastSeenAt: now, createdAt: now, online: true, agentType: 'PROXY_AGENT', agentMode: 'SERVICE_BOUND', version: '1.6.0', versionStatus: 'current', tlsMode: 'verified', heartbeatAgeMs: 200, owner: ana }
const lastDialog = (): { content: string; onPositiveClick(): Promise<void> } => mocks.dialog.mock.calls.at(-1)?.[0] as { content: string; onPositiveClick(): Promise<void> }

beforeEach(() => {
  vi.clearAllMocks(); mocks.tabs.length = 0; mocks.channel = false; mocks.licensed = true
  vi.stubGlobal('window', { addEventListener: mocks.listen, removeEventListener: mocks.unlisten, open: vi.fn(), location: { origin: 'https://na.example.test' }, confirm: () => true })
  vi.stubGlobal('navigator', { clipboard: { writeText: mocks.copied }, platform: 'Linux', userAgent: 'x' })
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value) }, removeItem: (key: string) => { store.delete(key) } })
  mocks.copied.mockResolvedValue(undefined)
  for (const list of [mocks.forwardings.listAll, mocks.forwardings.list]) list.mockResolvedValue({ data: [forwarding, { ...forwarding, id: 2, hostId: 2, hostName: 'db', description: null, bindAddress: '0.0.0.0' }] })
  mocks.tunnels.list.mockResolvedValue({ data: [tunnel, { ...tunnel, id: 't2', hostId: 9, hostName: 'outro', usedPortFallback: true }] })
  mocks.hosts.list.mockResolvedValue({ data: { data: [{ id: 1, name: 'web', ip: 'x', port: 22, accessProtocol: 'ssh' }], total: 1 } })
  mocks.hosts.listVisibleByIds.mockResolvedValue({ data: [{ id: 1, name: 'web-prod' }] })
  mocks.snippets.list.mockResolvedValue({ data: [snippet, { ...snippet, id: 2, name: 'Livre', scope: 'PERSONAL', groupId: null, group: null }, { ...snippet, id: 3, name: 'Órfão', groupId: 99, group: null }] })
  mocks.groups.list.mockResolvedValue({ data: [group] })
  mocks.agents.list.mockResolvedValue({ data: [agent, { ...agent, id: 2, name: 'Filial', online: false, agentType: 'PRIVATE_ACCESS_CONNECTOR', isDefault: true, maintenanceMode: true, poolName: 'sp', privateAccess: { allowedCidrs: ['0.0.0.0/0'], allowedPorts: [22] } }, { ...agent, id: 3, name: 'Antigo', online: false, revokedAt: now }] })
  mocks.agents.downloads.mockResolvedValue({ data: [] }); mocks.agents.impact.mockResolvedValue({ data: { hostCount: 0, activeSessionCount: 2 } })
  mocks.logs.listAdmin.mockResolvedValue({ data: { data: [{ id: 1, action: 'LINK_USED', targetType: 'HostLink', targetId: 12, adminName: 'Ana', timestamp: now, details: '{"ip":"x"}' }] } })
  mocks.sftp.ping.mockResolvedValue({ data: { ok: true, home: '/' } })
  mocks.sftp.list.mockResolvedValue({ data: { path: '/', entries: [{ name: 'docs', path: '/docs', type: 'directory', size: 0, permissions: 'rwx', modifiedAt: now }, { name: 'a.txt', path: '/a.txt', type: 'file', size: 2048, permissions: 'rw-', modifiedAt: now }] } })
})

describe('workspace pieces (NA-0234)', () => {
  it('explains each screen in the "?" with the variables the product really resolves', async () => {
    expect(await renderPiece(LinkHelp)).toContain('{{HOST.IP}}')
    expect(await renderPiece(TunnelHelp)).toContain('publique o túnel pelo agente pessoal')
    expect(await renderPiece(SnippetHelp)).toContain('df -h'); expect(await renderPiece(AgentHelp)).toMatch(/<dl/)
  })
  it('marks the chosen segment and names the group of choices', async () => {
    const html = await renderPiece(SegmentedControl, { modelValue: 'a', label: 'Mostrar', options: [{ value: 'a', label: 'Um' }, { value: 'b', label: 'Dois' }] })
    expect(html).toContain('aria-label="Mostrar"'); expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
  })
  it.each([['pasta', 'directory', 'directory'], ['atual', 'symlink', 'symlink'], ['x.ZIP', 'file', 'archive'], ['x.png', 'file', 'image'], ['x.sh', 'file', 'code'], ['leia', 'file', 'text']])('draws %s as %s', async (name, type, kind) => {
    expect(await renderPiece(FileIcon, { entry: { name, type } })).toContain(`data-file-kind="${kind}"`)
  })
  it('describes a snippet in one line instead of loose tags', async () => {
    const html = await renderPiece(SnippetCard, { snippet, owner: true, showGroup: true, favorite: true })
    expect(html).toContain('Equipe · Operação · criado por Ana'); expect(html).toContain('<circle')
    const macro = await renderPiece(SnippetCard, { snippet, owner: false, meta: { kind: 'SEQUENCE', secretAliases: ['db'], preview: 'x', stepCount: 1, searchText: '' } })
    expect(macro).toContain('1 passo'); expect(macro).toContain('usa segredo')
  })
  it('import and export stay available to the screen menu', async () => { expect(await renderPiece(SnippetTransfer, { snippets: [] })).toContain('data-snippet-import') })
  it('agent operations count in words', async () => {
    const f = mount<{ loadImpact(): Promise<void>; loadHistory(): Promise<void> }>(defineComponent({ ...AgentOperationsPanel, props: { agent: { default: () => agent } } } as never))
    mocks.agents.history.mockResolvedValue({ data: { reconnects: 1, disconnects: 0, events: [{ action: 'agent_connected', createdAt: now }] } })
    await f.state.loadImpact(); await f.state.loadHistory(); f.unmount()
    expect(mocks.agents.impact).toHaveBeenCalledWith(1); expect(mocks.agents.history).toHaveBeenCalledWith(1)
  })
})

describe('when the connection fails', () => {
  it('tells an unknown list from an old one', async () => {
    expect(await renderPiece(LoadProblem, { loadedAt: null, loading: false })).toContain('data-load-problem="failed"')
    const stale = await renderPiece(LoadProblem, { loadedAt: new Date(now), loading: true })
    expect(stale).toContain('data-load-problem="stale"'); expect(stale).toContain('Você está vendo os dados de')
  })
  it('keeps the last list on screen and loads it again when the connection is back', async () => {
    const f = mount<{ load(): Promise<void> }>(SnippetsView); await flush()
    mocks.snippets.list.mockRejectedValueOnce(new Error('x')); await f.state.load()
    const html = await f.html(); expect(html).toContain('data-load-problem="stale"'); expect(html).toContain('Disco')
    const listeners = mocks.listen.mock.calls.filter(([name]: unknown[]) => name === 'online').map(([, listener]: unknown[]) => listener as () => void)
    for (const listener of listeners) listener()
    await flush(); expect(await f.html()).not.toContain('data-load-problem'); const calls = mocks.snippets.list.mock.calls.length
    for (const listener of listeners) listener()
    await flush(); expect(mocks.snippets.list).toHaveBeenCalledTimes(calls); f.unmount()
    expect(mocks.unlisten).toHaveBeenCalledWith('online', expect.any(Function))
  })
  it('announces an agent that dropped while the server was unreachable', async () => {
    const f = mount<{ refreshAgents(): Promise<void>; reload(): Promise<void> }>(AgentsView); await flush()
    mocks.agents.list.mockRejectedValueOnce(new Error('x')); await f.state.refreshAgents(); expect(await f.html()).toContain('data-load-problem="stale"')
    mocks.agents.list.mockResolvedValue({ data: [{ ...agent, online: false, lastDisconnectReason: 'heartbeat timeout' }] }); await f.state.reload()
    expect(mocks.warning).toHaveBeenCalledWith('Notebook: O agente deixou de responder.', expect.anything()); f.unmount()
  })
  it('agents appear even without the installers', async () => {
    mocks.agents.downloads.mockRejectedValue(new Error('x')); const f = mount(AgentsView); await flush()
    const html = await f.html(); expect(html).toContain('Notebook'); expect(html).not.toContain('data-load-problem'); f.unmount()
  })
})

describe('Tunnels', () => {
  interface State { search: string; showModal: boolean; deleting: unknown; loading: boolean; runRowAction(key: string, fw: unknown): void; endpointHint(row: unknown): string }
  it('shows state in words, exposure and the row menu', async () => {
    const f = mount<State>(ForwardingsView); await flush()
    const html = await f.html()
    expect(html).toContain('Aberto'); expect(html).toContain('Fechado'); expect(html).toContain('Visível para toda a rede do servidor'); expect(html).toContain('data-active-tunnel')
    expect(f.state.endpointHint({ ...tunnel, usedPortFallback: true })).toContain('preferida')
    f.state.runRowAction('delete', forwarding); expect(f.state.deleting).toEqual(forwarding)
    f.state.runRowAction('edit', forwarding); expect(f.state.showModal).toBe(true); await f.html()
    f.state.search = 'zzz'; expect(await f.html()).toContain('Nenhum túnel encontrado'); f.unmount()
  })
  it('invites to the first tunnel when there is none', async () => {
    for (const list of [mocks.forwardings.listAll, mocks.forwardings.list]) list.mockResolvedValue({ data: [] })
    const f = mount<State>(ForwardingsView); await flush(); expect(await f.html()).toContain('Nenhum túnel ainda'); f.unmount()
  })
})

describe('Links', () => {
  interface State { tab: string; search: string; temporarySearch: string; selectedTemporaryLink: unknown; filteredTemporaryLinks: Array<Record<string, unknown>>; paginatedLinks: unknown[]
    runShortcutAction(key: string, item: unknown): void; runTemporaryAction(key: string, item: unknown): void; temporaryActions(item: unknown): Array<{ key: string }>; clearTemporaryFilters(): void; openLink(item: unknown): void }
  const host = { id: 1, name: 'web', ip: '10.0.0.1', port: 22, sshUser: 'ops' }
  const link = (label: string, extra = {}): object => ({ host, link: { label, urlTemplate: 'https://x.example.test/{{HOST.NAME}}', openMode: 'same_tab', sourceType: 'integration', sourceProvider: 'onepassword', ...extra } })
  const once = { id: 12, type: 'public_once', hostId: 1, hostName: 'web', hostIp: 'x', createdBy: ana, createdAt: now, expiresAt: future, status: 'active', activeSessions: 1, pinRequired: true, pin: '4821', url: 'https://na.example.test/j' }
  beforeEach(() => {
    mocks.hosts.listAssociatedLinksCatalog.mockResolvedValue({ data: [link('Erro', { sourceStatus: 'error' }), link('Velho', { sourceStatus: 'stale' }), link('Novo', { sourceStatus: 'synced' }), link('Manual', { sourceType: 'manual', sourceProvider: null })] })
    mocks.hostLinks.listTemporary.mockResolvedValue({ data: [once, { ...once, id: 13, type: 'authenticated', status: 'expired', activeSessions: 0, pin: null, url: null }] })
    mocks.shared.list.mockResolvedValue({ data: [{ id: 5, hostId: 1, hostName: 'web', owner: ana, createdAt: now, expiresAt: future, status: 'active', activeParticipants: 2, url: null }] })
  })
  it('shortcuts say only what needs attention and open, copy or lead to the host', async () => {
    const f = mount<State>(LinksView); await flush(); const html = await f.html()
    expect(html).toContain('Falha ao sincronizar com 1Password'); expect(html).toContain('não sincroniza há algum tempo'); expect(html).toContain('Sincronizado de 1Password'); expect(html).toContain('https://x.example.test/web')
    const [item] = f.state.paginatedLinks
    f.state.runShortcutAction('copy', item); await flush(); expect(mocks.copied).toHaveBeenCalledWith('https://x.example.test/web')
    f.state.runShortcutAction('host', item); expect(mocks.push).toHaveBeenCalledWith({ name: 'hosts', query: { hostId: '1' } }); f.state.openLink(item)
    mocks.copied.mockRejectedValueOnce(new Error('x')); f.state.runShortcutAction('copy', item); await flush(); expect(mocks.error).toHaveBeenCalled()
    f.state.search = 'zzz'; expect(await f.html()).toContain('Nenhum atalho encontrado'); f.unmount()
  })
  it('temporary access: usage in words, details, PIN and confirmed revocation', async () => {
    const f = mount<State>(LinksView); await flush(); f.state.tab = 'temporary'; const html = await f.html()
    expect(html).toContain('1 sessão'); expect(html).toContain('2 pessoas'); expect(html).toContain('Expirado')
    const row = f.state.filteredTemporaryLinks.find((item) => item.id === 12)
    expect(f.state.temporaryActions(row).map(({ key }) => key)).toEqual(['details', 'copy', 'pin', 'revoke'])
    f.state.runTemporaryAction('pin', row); f.state.runTemporaryAction('copy', row); await flush(); expect(mocks.copied).toHaveBeenCalledWith('4821')
    f.state.runTemporaryAction('details', row); await flush(); expect(f.state.selectedTemporaryLink).toEqual(row); expect(await f.html()).toContain('Link #12')
    f.state.runTemporaryAction('revoke', row); expect(mocks.hostLinks.revoke).not.toHaveBeenCalled(); await lastDialog().onPositiveClick(); expect(mocks.hostLinks.revoke).toHaveBeenCalledWith(12)
    mocks.shared.revoke.mockRejectedValueOnce(new Error('x')); f.state.runTemporaryAction('revoke', f.state.filteredTemporaryLinks.find((item) => item.kind === 'live')); await lastDialog().onPositiveClick(); expect(mocks.error).toHaveBeenCalled()
    f.state.temporarySearch = 'zzz'; expect(await f.html()).toContain('Nenhum acesso encontrado'); f.state.clearTemporaryFilters(); expect(f.state.temporarySearch).toBe('')
    mocks.logs.listAdmin.mockRejectedValue(new Error('x')); f.state.runTemporaryAction('details', row); await flush(); expect(await f.html()).toContain('Não foi possível carregar o histórico'); f.unmount()
  })
  it('a failed list never looks empty', async () => {
    mocks.hosts.listAssociatedLinksCatalog.mockRejectedValue(new Error('x')); mocks.hostLinks.listTemporary.mockRejectedValue(new Error('x'))
    const f = mount<State>(LinksView); await flush(); expect(await f.html()).toContain('Isso não quer dizer que ela esteja vazia'); f.state.tab = 'temporary'; expect(await f.html()).toContain('Isso não quer dizer que ela esteja vazia'); f.unmount()
  })
})

describe('Snippets', () => {
  interface State { viewMode: string; search: string; scopeFilter: string; libraryMode: string; showFilters: boolean; showModal: boolean; showGroupModal: boolean; filtered: unknown[]; isNarrowed: boolean; clearFilters(): void; runMore(key: string): void; runGroupAction(key: string, g: unknown): void; remove(s: unknown): void }
  it('filters, groups, menus and confirmed deletion', async () => {
    const f = mount<State>(SnippetsView); await flush(); expect(await f.html()).toContain('Disco')
    f.state.showFilters = true; f.state.scopeFilter = 'PERSONAL'; const html = await f.html(); expect(html).toContain('Filtros (1)'); expect(f.state.filtered).toHaveLength(1)
    f.state.libraryMode = 'favorites'; f.state.search = 'zzz'; expect(await f.html()).toContain('Mude a busca ou limpe os filtros')
    f.state.clearFilters(); expect(f.state.isNarrowed).toBe(false)
    f.state.runMore('group'); expect(f.state.showGroupModal).toBe(true); f.state.runMore('import'); f.state.runMore('export')
    f.state.runGroupAction('edit', group); f.state.runGroupAction('delete', group); expect(mocks.groups.remove).not.toHaveBeenCalled(); await lastDialog().onPositiveClick(); expect(mocks.groups.remove).toHaveBeenCalledWith(10)
    f.state.remove(snippet); expect(lastDialog().content).toContain('Disco'); await lastDialog().onPositiveClick(); expect(mocks.snippets.remove).toHaveBeenCalledWith(1)
    mocks.snippets.remove.mockRejectedValueOnce(new Error('x')); mocks.groups.remove.mockRejectedValueOnce(new Error('x'))
    f.state.remove(snippet); await lastDialog().onPositiveClick(); f.state.runGroupAction('delete', group); await lastDialog().onPositiveClick(); expect(mocks.error).toHaveBeenCalledTimes(2); f.unmount()
  })
  it('invites to the first snippet when the library is empty', async () => {
    mocks.snippets.list.mockResolvedValue({ data: [] }); const f = mount<State>(SnippetsView); await flush(); expect(await f.html()).toContain('Nenhum snippet ainda'); f.unmount()
  })
})

describe('Agents', () => {
  interface State { agents: Array<Record<string, unknown>>; agentStatusFilter: string; agentSearch: string; expandedAgentId: number | null; showForm: boolean; refreshUnavailable: boolean; agentActions(a: unknown): Array<{ key: string }>; runAgentAction(key: string, a: unknown): void; clearFilters(): void; load(): Promise<void>; beginAgentSetup(): void }
  it('states in words, details on demand and destructive actions with impact', async () => {
    const f = mount<State>(AgentsView); await flush(); const html = await f.html()
    expect(html).toContain('Offline'); expect(html).toContain('novas conexões pausadas'); expect(html).toContain('Pool sp'); expect(html).toContain('Revogado')
    f.state.expandedAgentId = 2; expect(await f.html()).toContain('0.0.0.0/0')
    expect(f.state.agentActions(agent).map(({ key }) => key)).toEqual(['default', 'revoke', 'delete']); expect(f.state.agentActions({ ...agent, revokedAt: now, isDefault: true }).map(({ key }) => key)).toEqual(['reactivate', 'delete'])
    f.state.runAgentAction('revoke', agent); await flush(); expect(lastDialog().content).toContain('Nenhum host usa este agente. 2 sessões abertas agora.'); await lastDialog().onPositiveClick(); expect(mocks.agents.revoke).toHaveBeenCalledWith(1)
    f.state.runAgentAction('delete', agent); mocks.agents.permanentDelete.mockRejectedValueOnce(new Error('x')); await lastDialog().onPositiveClick(); expect(mocks.error).toHaveBeenCalled()
    f.state.runAgentAction('default', agent); f.state.runAgentAction('reactivate', agent); await flush(); expect(mocks.agents.setDefault).toHaveBeenCalledWith(1); expect(mocks.agents.reactivate).toHaveBeenCalledWith(1)
    mocks.agents.impact.mockRejectedValueOnce(new Error('x')); f.state.runAgentAction('revoke', agent); await flush()
    f.state.agentSearch = 'zzz'; expect(await f.html()).toContain('Mostrar todos'); f.state.clearFilters(); expect(f.state.agentStatusFilter).toBe('all')
    f.state.beginAgentSetup(); expect(f.state.showForm).toBe(true); f.unmount()
  })
  it('a failed list never says that there are no agents', async () => {
    mocks.agents.list.mockRejectedValue(new Error('x')); const f = mount<State>(AgentsView); await flush()
    const html = await f.html(); expect(html).toContain('Isso não quer dizer que ela esteja vazia'); expect(html).not.toContain('Nenhum agente ainda'); f.unmount()
  })
})

describe('Files', () => {
  interface Page { hostName: string; goBack(): void }
  interface Manager { status: string; showTransferPanel: boolean; showMkdirDialog: boolean; showTouchDialog: boolean; runCreate(key: string): void; runUtility(key: string): void; entryActions(entry: unknown): Array<{ key: string; danger?: boolean }>; sorted: unknown[] }
  it('names the host and goes back to where the person came from', async () => {
    const f = mount<Page>(FileManagerView); await flush(); expect(f.state.hostName).toBe('web-prod'); f.state.goBack(); expect(mocks.push).toHaveBeenLastCalledWith({ name: 'hosts' }); f.unmount()
    mocks.tabs.push({ hostId: 1, hostName: 'aberto', sessionId: 4 }); const open = mount<Page>(FileManagerView); await flush(); expect(open.state.hostName).toBe('aberto'); open.state.goBack(); expect(mocks.push).toHaveBeenLastCalledWith({ name: 'terminal' }); open.unmount()
    mocks.tabs.length = 0; mocks.hosts.listVisibleByIds.mockRejectedValue(new Error('x')); const unknown = mount<Page>(FileManagerView); await flush(); expect(unknown.state.hostName).toBe('host #1'); unknown.unmount()
  })
  it('one main action, creation in a menu and deletion last', async () => {
    mocks.channel = true
    const f = mount<Manager>(defineComponent({ ...FileManager, props: { hostId: { default: 1 }, sessionId: { default: 4 } } } as never)); await flush()
    f.state.runCreate('folder'); expect(f.state.showMkdirDialog).toBe(true); f.state.runCreate('file'); expect(f.state.showTouchDialog).toBe(true); f.state.runUtility('edit'); f.state.runUtility('copy')
    expect(f.state.entryActions({ name: 'a.txt', path: '/a.txt', type: 'file' }).at(-1)).toMatchObject({ key: 'delete', danger: true }); f.unmount()
  })
})

describe('what each control does', () => {
  it('Links: search, clear, page, details and copy from the drawer', async () => {
    const host = { id: 1, name: 'web', ip: '10.0.0.1', port: 22, sshUser: 'ops' }
    mocks.hosts.listAssociatedLinksCatalog.mockResolvedValue({ data: Array.from({ length: 30 }, (_, i) => ({ host, link: { label: `Atalho ${i}`, urlTemplate: 'https://x.example.test/', openMode: 'same_tab', sourceType: 'manual', sourceProvider: null } })) })
    const once = { type: 'public_once', hostId: 1, hostName: 'web', hostIp: '10.0.0.1', createdBy: ana, createdAt: now, expiresAt: future, status: 'active', activeSessions: 1, pinRequired: true, pin: '4821', url: 'https://na.example.test/j' }
    mocks.hostLinks.listTemporary.mockResolvedValue({ data: Array.from({ length: 30 }, (_, i) => ({ ...once, id: i + 1 })) }); mocks.shared.list.mockResolvedValue({ data: [] })
    const f = mount<{ search: string; shortcutPage: number; tab: string; temporarySearch: string; temporaryTypeFilter: string; temporaryStatusFilter: string; paginatedLinks: unknown[]; filteredTemporaryLinks: unknown[]; selectedTemporaryLink: unknown; runTemporaryAction(key: string, item: unknown): void }>(LinksView); await flush(); await f.html()
    const first = f.state.paginatedLinks[0]; control('NPagination', '').type(2, 'page'); expect(f.state.paginatedLinks[0]).not.toEqual(first)
    f.state.search = 'zzz'; await f.html(); control('NButton', 'Limpar').press(); expect(f.state.search).toBe('')
    f.state.tab = 'temporary'; await f.html(); f.state.temporaryTypeFilter = 'live'; await f.html(); control('NButton', 'Limpar').press(); expect(f.state.temporaryTypeFilter).toBe('all')
    f.state.runTemporaryAction('details', f.state.filteredTemporaryLinks[0]); await flush(); await f.html(); mocks.copied.mockClear()
    control('NButton', messages.linksPage.copyPin).press(); await flush(); expect(mocks.copied).toHaveBeenCalledWith('4821')
    f.unmount()
  })
  it('Links: an empty catalogue leads to the hosts', async () => {
    mocks.hosts.listAssociatedLinksCatalog.mockResolvedValue({ data: [] }); mocks.hostLinks.listTemporary.mockResolvedValue({ data: [] }); mocks.shared.list.mockResolvedValue({ data: [] })
    const f = mount<{ tab: string }>(LinksView); await flush(); await f.html(); control('NButton', 'Hosts').press(); expect(mocks.push).toHaveBeenCalledWith({ name: 'hosts' })
    f.state.tab = 'temporary'; expect(await f.html()).not.toContain('Limpar'); f.unmount()
  })
  it('Snippets: a failed save keeps the group form open and says why', async () => {
    const f = mount<{ showGroupModal: boolean; groupForm: { name: string; description: string }; saveGroup(): Promise<void>; runMore(key: string): void; runGroupAction(key: string, g: unknown): void }>(SnippetsView); await flush()
    f.state.runMore('group'); await f.state.saveGroup(); expect(mocks.groups.create).not.toHaveBeenCalled()
    f.state.groupForm.name = ' Rede '; mocks.groups.create.mockRejectedValueOnce({ response: { data: { code: 'SNIPPET_GROUP_DUPLICATE' } } }); await f.state.saveGroup()
    expect(f.state.showGroupModal).toBe(true); expect(mocks.error).toHaveBeenCalledTimes(1)
    mocks.groups.create.mockRejectedValueOnce(new Error('x')); await f.state.saveGroup(); expect(mocks.error).toHaveBeenCalledTimes(2)
    await f.state.saveGroup(); expect(mocks.groups.create).toHaveBeenLastCalledWith({ name: 'Rede', description: null, scope: 'PERSONAL' }); expect(f.state.showGroupModal).toBe(false)
    f.state.runGroupAction('edit', group); f.state.groupForm.description = 'Plantão'; await f.state.saveGroup(); expect(mocks.groups.update).toHaveBeenCalledWith(10, { name: 'Operação', description: 'Plantão', scope: 'TEAM' }); f.unmount()
  })
  it('Snippets: groups are named, orphans are marked and filters clear in one press', async () => {
    const f = mount<{ viewMode: string; search: string; showFilters: boolean; showSnippetTemplates: boolean; showSecretCatalog: boolean; showModal: boolean; openCreate(): void }>(SnippetsView); await flush()
    f.state.viewMode = 'grouped'; const html = await f.html(); expect(html).toContain('data-snippet-bucket="10"'); expect(html).toContain('data-snippet-bucket="unavailable-99"'); expect(html).toContain('data-snippet-bucket="ungrouped"')
    control('NButton', 'Filtros').press(); expect(f.state.showFilters).toBe(true)
    f.state.search = 'zzz'; await f.html(); control('NButton', 'Limpar').press(); expect(f.state.search).toBe('')
    f.state.openCreate(); await flush(); f.state.showSnippetTemplates = true; f.state.showSecretCatalog = true; await f.html(); expect(f.state.showModal).toBe(true); f.unmount()
  })
  it('Agents: the form asks only what the chosen type needs and warns about an open network', async () => {
    const f = mount<{ showForm: boolean; newName: string; privateAccessCidrs: string; privateAccessPorts: string; privateAccessSiteName: string; privateAccessEnvironment: string; setNewAgentType(type: string): void; beginAgentSetup(): void }>(AgentsView); await flush()
    f.state.beginAgentSetup(); expect(await f.html()).toContain('agent-mode-label')
    f.state.setNewAgentType('PRIVATE_ACCESS_CONNECTOR'); expect(await f.html()).not.toContain('agent-mode-label')
    control('NInput', messages.agents.privateAccessSitePlaceholder).type('Filial'); control('NInput', messages.agents.privateAccessEnvironmentPlaceholder).type('Produção'); control('NInput', messages.agents.privateAccessPortsPlaceholder).type('22')
    expect([f.state.privateAccessSiteName, f.state.privateAccessEnvironment, f.state.privateAccessPorts]).toEqual(['Filial', 'Produção', '22'])
    expect(await f.html()).not.toContain(messages.agents.privateAccessWideOpenWarning); control('NInput', messages.agents.privateAccessCidrsPlaceholder).type('0.0.0.0/0'); expect(await f.html()).toContain(messages.agents.privateAccessWideOpenWarning)
    control('NInput', messages.agents.namePlaceholder).type('Filial SP'); expect(f.state.newName).toBe('Filial SP')
    control('NButton', 'Cancelar').press(); expect(f.state.showForm).toBe(false); f.unmount()
  })
  it('Agents: details open and close on the row; an empty list offers the installation', async () => {
    const f = mount<{ expandedAgentId: number | null; agents: unknown[]; showForm: boolean }>(AgentsView); await flush(); await f.html()
    control('NButton', messages.agents.showDetails).press(); const open = f.state.expandedAgentId; expect(open).not.toBeNull()
    await f.html(); control('NButton', messages.agents.hideDetails).press(); expect(f.state.expandedAgentId).toBeNull()
    f.state.agents = []; await f.html(); control('NButton', messages.agents.install).press(); expect(f.state.showForm).toBe(true); f.unmount()
  })
  it('Agents: the details show the last known facts of who is offline', async () => {
    mocks.agents.list.mockResolvedValue({ data: [{ ...agent, online: false, hostname: null, lastHostname: 'nb-01', remoteIp: null, lastRemoteIp: '10.0.0.8', connectedAt: null, lastConnectedAt: now, lastDisconnectedAt: now }] })
    const f = mount<{ expandedAgentId: number | null }>(AgentsView); await flush(); f.state.expandedAgentId = 1
    const html = await f.html(); expect(html).toContain('nb-01'); expect(html).toContain('10.0.0.8'); expect(html).toContain(messages.agents.diagnostics.lastKnown); f.unmount()
  })
  it('without the licence nothing is listed nor changed', async () => {
    mocks.licensed = false; const f = mount<{ agents: unknown[]; runAgentAction(key: string, a: unknown): void }>(AgentsView); await flush(); expect(f.state.agents).toEqual([])
    f.state.runAgentAction('default', agent); f.state.runAgentAction('reactivate', agent); await flush(); expect(mocks.agents.list).not.toHaveBeenCalled(); expect(mocks.agents.setDefault).not.toHaveBeenCalled(); expect(mocks.agents.reactivate).not.toHaveBeenCalled(); f.unmount()
    const tunnels = mount(ForwardingsView); await flush(); expect(mocks.tunnels.list).not.toHaveBeenCalled(); tunnels.unmount()
    const library = mount<{ remove(s: unknown): void }>(SnippetsView); await flush(); library.state.remove(snippet); expect(mocks.dialog).not.toHaveBeenCalled(); library.unmount()
  })
  it('Tunnels: the search clears in one press and every page of hosts is loaded', async () => {
    mocks.hosts.list.mockImplementation(({ page }: { page: number }) => Promise.resolve({ data: { data: [{ id: page, name: `h${page}`, ip: 'x', port: 22, accessProtocol: 'ssh' }], total: 3, limit: 1 } }))
    const f = mount<{ search: string; hosts: unknown[] }>(ForwardingsView); await flush(); expect(f.state.hosts).toHaveLength(3)
    f.state.search = 'zzz'; await f.html(); control('NButton', messages.forwardingsPage.clearSearch).press(); expect(f.state.search).toBe(''); f.unmount()
  })
  it('Agent operations: pause, pool, new credential and the reason of a refusal', async () => {
    const panel = (extra = {}): Component => defineComponent({ ...AgentOperationsPanel, props: { agent: { default: () => ({ ...agent, ...extra }) } } } as never)
    interface State { operationError: string; rotatedToken: string; poolName: string; priority: number | null; checks: Array<{ key: string; ok: boolean; detail: string }>; rotate(): Promise<void>; savePool(): Promise<void>; toggleMaintenance(): Promise<void>; copyToken(): Promise<void> }
    const f = mount<State>(panel()); await f.html()
    mocks.agents.setMaintenance.mockRejectedValueOnce({ response: { data: { message: 'Há sessões abertas' } } }); control('NButton', messages.agents.operations.pause).press(); await flush(); expect(await f.html()).toContain('Há sessões abertas')
    mocks.agents.setMaintenance.mockResolvedValue({}); await f.state.toggleMaintenance(); expect(mocks.agents.setMaintenance).toHaveBeenLastCalledWith(1, true); expect(mocks.success).toHaveBeenCalledWith(messages.agents.operations.paused)
    control('NButton', messages.agents.operations.rotate).press(); expect(mocks.agents.rotateToken).not.toHaveBeenCalled(); mocks.agents.rotateToken.mockResolvedValue({ data: { token: 'novo' } }); await lastDialog().onPositiveClick(); expect(f.state.rotatedToken).toBe('novo')
    await f.html(); control('NButton', 'Copiar').press(); await flush(); expect(mocks.copied).toHaveBeenCalledWith('novo'); mocks.copied.mockRejectedValueOnce(new Error('x')); await f.state.copyToken(); expect(mocks.error).toHaveBeenCalled()
    f.state.poolName = 'sp'; f.state.priority = null; mocks.agents.configurePool.mockResolvedValue({}); await f.state.savePool(); expect(mocks.agents.configurePool).toHaveBeenCalledWith(1, { poolName: 'sp', priority: 100 })
    mocks.agents.configurePool.mockRejectedValueOnce(new Error('x')); mocks.success.mockClear(); await f.state.savePool(); expect(mocks.success).not.toHaveBeenCalled(); expect(f.state.operationError).toBe(messages.agents.operations.error); f.unmount()
    const old = mount<State>(panel({ online: false, tlsMode: 'insecure', heartbeatAgeMs: null, versionStatus: 'outdated', minimumSupportedVersion: '2.0.0', maintenanceMode: true, poolName: 'rj', priority: 5 }))
    expect(old.state.checks.every(({ ok }) => !ok)).toBe(true); expect(old.state.checks.find(({ key }) => key === 'version')?.detail).toContain('2.0.0'); await old.state.toggleMaintenance(); expect(mocks.agents.setMaintenance).toHaveBeenLastCalledWith(1, false); old.unmount()
    const unknown = mount<State>(panel({ version: null, versionStatus: 'outdated', tlsMode: null })); expect(unknown.state.checks.filter(({ ok }) => !ok).map(({ key }) => key)).toEqual(['tls', 'version']); unknown.unmount()
  })
})
