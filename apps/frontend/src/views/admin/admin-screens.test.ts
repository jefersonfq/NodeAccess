import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VNode } from 'vue'
import { flushScreen as flush, mountScreen as mount, renderPiece } from '@/test-support/mount-screen'
import BastionsView from './BastionsView.vue'
import SessionAuditView from './SessionAuditView.vue'

const mocks = vi.hoisted(() => ({
  push: vi.fn(), warning: vi.fn(), success: vi.fn(), error: vi.fn(), dialog: vi.fn(), query: {},
  bastions: { list: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() }, pemKeys: vi.fn(), hosts: vi.fn(),
  audit: { list: vi.fn(), download: vi.fn(), saveBlobAs: vi.fn() }, settings: vi.fn(), jira: vi.fn(), openAi: vi.fn(), localAi: vi.fn(),
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }), useRoute: () => ({ query: mocks.query }) }))
vi.mock('naive-ui', async () => (await import('@/test-support/mount-screen')).naiveStubs(['NAlert', 'NButton', 'NCard', 'NDataTable', 'NDrawer', 'NDrawerContent', 'NDropdown', 'NForm', 'NFormItem', 'NInput', 'NInputNumber', 'NModal', 'NPagination', 'NSelect', 'NSpace', 'NSpin', 'NTag', 'NText', 'NTooltip'], { message: mocks, dialog: { warning: mocks.dialog } }))
vi.mock('@/services/bastion.service', () => ({ bastionService: mocks.bastions }))
vi.mock('@/services/pem-key.service', () => ({ pemKeyService: { list: mocks.pemKeys } }))
vi.mock('@/services/host.service', () => ({ hostService: { list: mocks.hosts } }))
vi.mock('@/services/sessionAudit.service', () => ({ sessionAuditService: mocks.audit }))
vi.mock('@/services/settings.service', () => ({ settingsService: { get: mocks.settings } }))
vi.mock('@/services/integration.service', () => ({ integrationService: { getJira: mocks.jira, getOpenAi: mocks.openAi, getLocalAi: mocks.localAi } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isAdmin: true, user: { id: 1, tenantId: 7 } }) }))
vi.mock('@/components/SkeletonTable.vue', () => ({ default: { render: () => null } }))

interface Column { key: string; render?: (row: unknown) => VNode }
const cell = (columns: Column[], key: string, row: unknown): VNode => columns.find((column) => column.key === key)!.render!(row)
const click = (node: VNode, event: object): void => { (node.props as { onClick(event: object): void }).onClick(event) }
const draw = (node: VNode): Promise<string> => renderPiece({ render: () => node })

beforeEach(() => {
  vi.clearAllMocks()
  for (const key of Object.keys(mocks.query)) delete mocks.query[key]
})

const legacy = { id: 5, name: 'ponte', ip: 'b.example.test', port: 22, sshUser: 'ops', authType: 'pem', pemKeySource: 'legacy', systemPemKeyId: null, sourceType: 'legacy', sourceHostId: null, usage: null }
const host = { id: 9, name: 'web', ip: 'w.example.test', port: 22, sshUser: 'ops', accessProtocol: 'ssh', connectionMode: 'direct', effectiveBastionId: null, onePasswordRef: null, authType: 'password', hasPasswordCredential: true, pemKeyId: null }
interface Bastions {
  form: Record<string, unknown>; showModal: boolean; error: string | null; columns: Column[]; eligibleHostOptions: Array<{ value: number }>
  openCreate(): void; openEdit(row: unknown): void; save(): Promise<void>; remove(row: unknown): void; usageDetails(row: unknown): string
}

describe('Bastions', () => {
  beforeEach(() => {
    mocks.bastions.list.mockResolvedValue({ data: [legacy, { ...legacy, id: 6, sourceHostId: 20 }] })
    mocks.pemKeys.mockResolvedValue({ data: [{ id: 3, name: 'chave' }] })
    mocks.hosts.mockResolvedValue({ data: { data: [
      host,
      { ...host, id: 10, authType: 'pem', pemKeyId: 3 },
      { ...host, id: 11, authType: 'pem_password', pemKeyId: 3 },
      { ...host, id: 12, hasPasswordCredential: false },
      { ...host, id: 13, authType: 'pem_password', hasPasswordCredential: false, pemKeyId: 3 },
      { ...host, id: 14, connectionMode: 'agent' }, { ...host, id: 15, effectiveBastionId: 5 }, { ...host, id: 16, onePasswordRef: 'ref' },
      { ...host, id: 17, accessProtocol: 'rdp' }, { ...host, id: 20 },
    ] } })
  })

  it('offers only hosts that can work as a bastion and creates from the chosen one', async () => {
    const f = mount<Bastions>(BastionsView); await flush()
    expect(f.state.eligibleHostOptions.map((option) => option.value)).toEqual([9, 10, 11])
    f.state.openCreate(); expect(await f.html()).toContain('Endereço, usuário e credenciais serão sempre lidos do Host')
    await f.state.save(); expect(mocks.warning).toHaveBeenCalledWith('Selecione o Host que atuará como bastion'); expect(mocks.bastions.create).not.toHaveBeenCalled()
    f.state.form.sourceHostId = 9; mocks.bastions.create.mockResolvedValue({}); await f.state.save()
    expect(mocks.bastions.create).toHaveBeenCalledWith({ sourceHostId: 9 }); expect(f.state.showModal).toBe(false)
    f.unmount()
  })

  it('edits a legacy bastion sending only the credential of the chosen kind', async () => {
    const f = mount<Bastions>(BastionsView); await flush()
    mocks.bastions.update.mockResolvedValue({})
    const sent = async (change: Record<string, unknown>): Promise<Record<string, unknown>> => {
      f.state.openEdit(legacy); Object.assign(f.state.form, change); await f.state.save()
      return mocks.bastions.update.mock.calls.at(-1)![1] as Record<string, unknown>
    }
    f.state.openEdit(legacy); expect(await f.html()).toContain('Fluxo legado')
    expect(await sent({ pemKey: 'conteudo' })).toMatchObject({ pemKey: 'conteudo', pemKeyName: 'ponte' })
    expect(await sent({ pemKey: 'conteudo', pemKeyName: 'outra' })).toMatchObject({ pemKeyName: 'outra' })
    expect(await sent({ pemKeySource: 'registered', systemPemKeyId: 3, pemKey: 'conteudo' })).not.toHaveProperty('pemKey')
    expect(await sent({ authType: 'password', password: 'x', pemKey: 'conteudo' })).toMatchObject({ authType: 'password', password: 'x' })
    expect(await sent({})).not.toHaveProperty('pemKey')
    f.state.openEdit({ ...legacy, pemKeySource: 'registered', systemPemKeyId: 3 }); expect(await f.html()).toContain('Rotacione ou exclua com cuidado')
    f.state.openEdit({ ...legacy, authType: 'password' }); expect(await f.html()).toContain('Editar bastion')
    f.unmount()
  })

  it('keeps the form open when saving fails and explains a refused deletion', async () => {
    const f = mount<Bastions>(BastionsView); await flush()
    f.state.openEdit(legacy)
    mocks.bastions.update.mockRejectedValueOnce({ response: { data: { message: 'Nome em uso' } } }).mockRejectedValueOnce(new Error('rede'))
    await f.state.save(); expect(mocks.error).toHaveBeenLastCalledWith('Nome em uso'); expect(f.state.showModal).toBe(true)
    await f.state.save(); expect(mocks.error).toHaveBeenLastCalledWith('Erro ao salvar bastion')
    f.state.remove(legacy)
    const { title, onPositiveClick } = mocks.dialog.mock.calls[0][0] as { title: string; onPositiveClick: (this: void) => Promise<void> }
    expect(title).toBe('Excluir "ponte"?')
    mocks.bastions.delete.mockResolvedValueOnce({}).mockRejectedValueOnce({ response: { data: { message: 'Em uso por 2 hosts' } } }).mockRejectedValueOnce(new Error('rede'))
    await onPositiveClick(); expect(mocks.success).toHaveBeenLastCalledWith('Bastion excluído')
    await onPositiveClick(); expect(mocks.error).toHaveBeenLastCalledWith('Em uso por 2 hosts')
    await onPositiveClick(); expect(mocks.error).toHaveBeenLastCalledWith('Erro ao excluir')
    f.unmount()
  })

  it('says who uses each bastion and where the credential comes from', async () => {
    const f = mount<Bastions>(BastionsView); await flush()
    const used = { ...legacy, usage: { directHostCount: 1, inheritedHostCount: 1, groupCount: 1, directHostNames: ['web'], groupNames: ['NOC'], inheritedHostNames: ['db'] } }
    expect(f.state.usageDetails(used)).toBe('Hosts diretos: web\nGrupos: NOC\nHosts herdados via grupo: db')
    expect(f.state.usageDetails(legacy)).toBe('Nenhum host ou grupo usa este bastion.')
    expect(f.state.usageDetails({ ...used, usage: { ...used.usage, directHostNames: [], groupNames: [], inheritedHostNames: [] } })).toBe('Nenhum host ou grupo usa este bastion.')
    expect(await draw(cell(f.state.columns, 'usage', used))).toContain('1 host direto · 1 grupo · 1 herdado')
    expect(await draw(cell(f.state.columns, 'usage', legacy))).toContain('—')
    expect(await draw(cell(f.state.columns, 'authType', legacy))).toContain('Colar PEM')
    expect(await draw(cell(f.state.columns, 'authType', { ...legacy, authType: 'password' }))).not.toContain('PEM')
    mocks.bastions.list.mockRejectedValueOnce(new Error('x')); await (f.state as unknown as { load(): Promise<void> }).load()
    expect(await f.html()).toContain('Tentar novamente')
    f.unmount()
  })
})

const session = { sessionId: 77, hostNameSnapshot: 'web', hostIpSnapshot: 'w.example.test', hostDeleted: false, userId: 4, userNameSnapshot: 'Ana', userEmailSnapshot: 'ana@example.test', ticketKey: 'OPS-1', status: 'COMPLETED', connectionMethod: 'web', routeSnapshot: null, aiSummaryText: null, aiSummaryStructured: null, startedAt: '2026-12-01T10:00:00Z', endedAt: '2026-12-01T11:02:03Z', bytesIn: 512, bytesOut: 3 * 1024 * 1024, commandCount: 2 }
interface Audit {
  columns: Column[]; error: string | null; status?: string; ticketKey: string; minCommandCount: number | null; page: number; aiHeaderLabel: string; aiReady: boolean; hasDashboardFilter: boolean; showTicketControls: boolean
  load(): Promise<void>; runSearch(): void; downloadRow(row: unknown): Promise<void>; formatDuration(row: unknown): string; formatBytes(value: number): string; formatDate(value: string | null): string; rowProps(row: unknown): { onClick(): void }; statusTagType: (this: void, value: string) => string
}
const localAi = { enabled: true, healthStatus: 'healthy', routingPolicy: 'local_only', localProvider: 'ollama', localBaseUrl: 'http://ia.example.test', localModel: 'm', networkProvider: null, networkBaseUrl: null, networkModel: null, hasNetworkApiKey: false }

describe('Session audit', () => {
  beforeEach(() => {
    mocks.audit.list.mockResolvedValue({ data: { data: [session], total: 1 } })
    mocks.settings.mockResolvedValue({ data: { license: { sessionAuditAiEnabled: true } } })
    mocks.jira.mockResolvedValue({ data: { enabled: true, hasApiToken: true, healthStatus: 'healthy' } })
    mocks.openAi.mockResolvedValue({ data: { enabled: false } }); mocks.localAi.mockResolvedValue({ data: localAi })
  })

  it('applies the filters received from the dashboard and the ones typed by the person', async () => {
    Object.assign(mocks.query, { status: 'FAILED', hostId: '9', periodDays: '30', aiRiskLevel: 'high' })
    const f = mount<Audit>(SessionAuditView); await flush()
    expect(mocks.audit.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'FAILED', hostId: 9, periodDays: 30, aiRiskLevel: 'high', page: 1 }))
    expect(f.state.hasDashboardFilter).toBe(true)
    f.state.ticketKey = 'OPS-1'; f.state.minCommandCount = 2.7; f.state.page = 3; f.state.runSearch(); await flush()
    expect(mocks.audit.list).toHaveBeenLastCalledWith(expect.objectContaining({ ticketKey: 'OPS-1', minCommandCount: 2, page: 1 }))
    expect(await f.html()).toContain('IA ativa')
    f.unmount()
  })

  it('ignores invalid filters from the address and hides the ticket without Jira', async () => {
    Object.assign(mocks.query, { hostId: '-1', periodDays: '9' }); mocks.jira.mockRejectedValue(new Error('x'))
    const f = mount<Audit>(SessionAuditView); await flush()
    f.state.ticketKey = 'OPS-1'; f.state.minCommandCount = 0; await f.state.load()
    expect(mocks.audit.list).toHaveBeenLastCalledWith(expect.objectContaining({ hostId: undefined, periodDays: undefined, ticketKey: undefined, minCommandCount: undefined }))
    expect(f.state.hasDashboardFilter).toBe(false); expect(f.state.columns.some((column) => column.key === 'ticket')).toBe(false)
    f.unmount()
  })

  it.each([
    ['local_only', {}, true], ['network_only', {}, false], ['prefer_local', {}, true], ['prefer_network', {}, true], ['other', {}, false],
    ['network_only', { networkProvider: 'x', networkBaseUrl: 'y', networkModel: 'z', hasNetworkApiKey: true }, true],
    ['prefer_local', { localModel: null }, false], ['local_only', { healthStatus: 'unhealthy' }, false], ['local_only', { enabled: false }, false],
  ])('AI is ready only with a usable provider: %s %o', async (routingPolicy, change, ready) => {
    mocks.localAi.mockResolvedValue({ data: { ...localAi, routingPolicy, ...change } })
    const f = mount<Audit>(SessionAuditView); await flush()
    expect(f.state.aiReady).toBe(ready); expect(f.state.aiHeaderLabel).toBe(ready ? 'IA ativa' : 'IA indisponível')
    f.unmount()
  })

  it('shows AI by license and by summaries already generated', async () => {
    mocks.settings.mockResolvedValue({ data: { license: { sessionAuditAiEnabled: false } } })
    const f = mount<Audit>(SessionAuditView); await flush()
    expect(f.state.aiHeaderLabel).toBe('IA oculta'); expect(mocks.openAi).not.toHaveBeenCalled(); expect(f.state.columns.some((column) => column.key === 'ai')).toBe(false)
    mocks.audit.list.mockResolvedValue({ data: { data: [{ ...session, aiSummaryText: 'ok' }], total: 1 } }); await f.state.load()
    expect(await draw(cell(f.state.columns, 'ai', { ...session, aiSummaryText: 'ok' }))).toContain('Gerado')
    expect(await draw(cell(f.state.columns, 'ai', session))).toContain('Sem IA')
    f.unmount()
  })

  it('describes each session: person, host, duration, traffic and origin', async () => {
    const f = mount<Audit>(SessionAuditView); await flush()
    const text = (key: string, change = {}): Promise<string> => draw(cell(f.state.columns, key, { ...session, ...change }))
    expect(await text('host', { hostDeleted: true })).toContain('w.example.test')
    expect(await text('user', { userNameSnapshot: null, userEmailSnapshot: null })).toContain('user #4')
    expect(await text('source', { connectionMethod: 'mcp_action_run' })).toContain('Automação'); expect(await text('source')).toContain('interativa')
    expect(await text('status', { status: 'RUNNING' })).toContain('Em andamento'); expect(await text('ticket')).toContain('OPS-1')
    expect(await text('traffic')).toContain('3.0 MB'); expect(await text('commandCount', { commandCount: 0 })).toContain('0'); expect(await text('duration')).toContain('1h 2m 3s')
    expect(f.state.formatBytes(2048)).toBe('2.0 KB'); expect(f.state.formatDate(null)).toBe('—')
    expect(f.state.formatDuration({ ...session, endedAt: '2026-12-01T10:01:05Z' })).toBe('1m 5s'); expect(f.state.formatDuration({ ...session, endedAt: '2026-12-01T10:00:09Z' })).toBe('9s')
    expect(f.state.formatDuration({ ...session, endedAt: '2026-11-01T10:00:00Z' })).toBe('—'); expect(f.state.formatDuration({ ...session, startedAt: new Date().toISOString(), endedAt: null })).toMatch(/^\ds$/)
    expect(['COMPLETED', 'FAILED', 'RUNNING', 'PURGED'].map(f.state.statusTagType)).toEqual(['success', 'error', 'warning', 'default'])
    f.unmount()
  })

  it('opens and downloads without opening the row, and says when something fails', async () => {
    const f = mount<Audit>(SessionAuditView); await flush()
    const event = { stopPropagation: vi.fn() }
    const buttons = (row: unknown): VNode[] => (cell(f.state.columns, 'actions', row).children as unknown as { default(): Array<VNode | null> }).default().filter((item): item is VNode => item !== null)
    const [playback, view, download] = buttons(session)
    click(playback, event); expect(mocks.push).toHaveBeenLastCalledWith({ name: 'admin-session-audit-detail', params: { sessionId: 77 }, query: { tab: 'playback' } })
    click(view, event); expect(mocks.push).toHaveBeenLastCalledWith(expect.objectContaining({ query: undefined }))
    click(cell(f.state.columns, 'sessionId', session), event); expect(event.stopPropagation).toHaveBeenCalledTimes(3)
    f.state.rowProps(session).onClick(); expect(mocks.push).toHaveBeenCalledTimes(4)
    mocks.audit.download.mockResolvedValueOnce({ data: 'conteudo' }).mockRejectedValueOnce(new Error('x'))
    click(download, event); await flush(); expect(mocks.audit.saveBlobAs).toHaveBeenCalledWith('conteudo', 'session-audit-77.jsonl')
    await f.state.downloadRow(session); expect(mocks.error).toHaveBeenCalledWith('Erro ao baixar sessão auditada')
    expect(buttons({ ...session, routeSnapshot: { auditKind: 'ai_action_run' } })).toHaveLength(2)
    mocks.audit.list.mockRejectedValueOnce(new Error('x')); await f.state.load(); expect(await f.html()).toContain('Erro ao carregar auditorias')
    f.unmount()
  })
})
