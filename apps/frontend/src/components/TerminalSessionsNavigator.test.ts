import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h, type ComponentOptions, type Ref, type SetupContext } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { HostPublic } from '@nodeaccess/shared'
import TerminalSessionsNavigator from './TerminalSessionsNavigator.vue'

const service = vi.hoisted(() => ({ list: vi.fn(), listVisibleByIds: vi.fn() }))
vi.mock('@/services/host.service', () => ({ hostService: service }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('naive-ui', () => Object.fromEntries(
  ['NAlert', 'NButton', 'NCard', 'NEmpty', 'NInput', 'NModal', 'NPagination', 'NSpin'].map(name => [
    name, defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => () =>
      name === 'NModal' && !attrs.show ? null : h(name, attrs, slots.default?.()) }),
  ]),
))

function host(id: number, connect = true): HostPublic {
  return { id, name: 'lab-' + id, accessProtocol: 'ssh', connectionMode: 'direct', accessPermissions: { connect } } as HostPublic
}
type Folder = { key: string; id: number | null }
interface NavigatorState {
  search: Ref<string>
  searchHosts: Ref<HostPublic[]>
  searchError: Ref<string | null>
  visibleCorporateNodes: Ref<Folder[]>
  visiblePersonalNodes: Ref<Folder[]>
  unfiledNode: Ref<Folder>
  allSearch: Ref<string>
  allHosts: Ref<HostPublic[]>
  allError: Ref<string | null>
  selectHost: (host: HostPublic, event: { detail: number }) => void
  toggleFolder: (node: Folder) => void
  loadBranch: (node: Folder, page?: number) => Promise<void>
  runSearch: (value: string) => Promise<void>
  openAllHosts: () => void
}
async function render(exercise: (state: NavigatorState) => Promise<void>, onSelectHost = vi.fn()): Promise<string> {
  const original = TerminalSessionsNavigator as ComponentOptions
  const component = defineComponent({
    ...original,
    async setup(props, context: SetupContext) {
      if (typeof original.setup !== 'function') throw new Error('Missing navigator setup')
      const state = original.setup(props, context) as NavigatorState
      await exercise(state)
      return state
    },
  })
  const app = createSSRApp(component, {
    onSelectHost, activeHostIds: [7], loading: false, error: null,
    summary: { folders: { 2: 1 }, unfiled: 1, all: 3 },
    folders: [{ id: 1, parentId: null, name: 'Root' }, { id: 2, parentId: 1, name: 'Child' }],
    inventory: [
      { id: 10, parentId: null, depth: 1, name: 'Team', type: 'FOLDER' },
      { id: 11, parentId: 10, depth: 2, name: 'Lab', type: 'FOLDER' },
      { id: 12, parentId: 11, hostId: 7, type: 'HOST' },
      { id: 13, parentId: 11, hostId: 8, type: 'HOST' },
    ],
  })
  app.config.globalProperties.$t = (key: string): string => key
  return renderToString(app)
}

beforeEach(() => { vi.resetAllMocks() })

describe('TerminalSessionsNavigator', () => {
  it('honors the browser click count after a delay and preserves keyboard and permission checks', async () => {
    const select = vi.fn()
    service.list.mockResolvedValue({ data: { data: [host(7), host(8, false)] } })
    const html = await render(async state => {
      state.search.value = ' lab '
      await state.runSearch(state.search.value)
      expect(service.list).toHaveBeenCalledWith({ page: 1, limit: 20, search: 'lab' })
      const [allowed, denied] = state.searchHosts.value
      state.selectHost(allowed, { detail: 1 })
      expect(select).toHaveBeenCalledTimes(1)
      vi.useFakeTimers()
      try {
        vi.advanceTimersByTime(650)
        state.selectHost(allowed, { detail: 2 })
        state.selectHost(denied, { detail: 1 })
        expect(select).toHaveBeenCalledTimes(1)
        state.selectHost(allowed, { detail: 0 })
        state.selectHost(allowed, { detail: 1 })
      } finally { vi.useRealTimers() }
    }, select)
    expect(select.mock.calls).toEqual([[host(7)], [host(7)], [host(7)]])
    expect(html).toContain('aria-current="true"')
    const deniedButton = html.match(/<button[^>]*data-terminal-sessions-host="8"[^>]*>/)?.[0]
    expect(deniedButton).toContain('disabled')
  })

  it('retries a nested corporate folder and preserves inventory order without reloading cached hosts', async () => {
    service.listVisibleByIds.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ data: [host(8), host(7)] })
    const html = await render(async state => {
      const folders = state.visibleCorporateNodes
      expect(folders.value).toHaveLength(1)
      state.toggleFolder(folders.value[0])
      expect(service.listVisibleByIds).not.toHaveBeenCalled()
      const lab = folders.value[1]
      await state.loadBranch(lab)
      expect(service.listVisibleByIds).toHaveBeenCalledWith([7, 8])
      await state.loadBranch(lab)
      state.toggleFolder(lab)
      expect(service.listVisibleByIds).toHaveBeenCalledTimes(2)
    })
    expect(html).toMatch(/lab-7[\s\S]*lab-8/)
    expect(html).not.toContain('data-terminal-folder-retry')
  })

  it('keeps personal and unfiled pages distinct and deduplicates repeated rows', async () => {
    service.list.mockResolvedValueOnce({ data: { data: [host(7)], total: 2 } })
      .mockResolvedValueOnce({ data: { data: [host(7), host(9)], total: 2 } })
      .mockResolvedValueOnce({ data: { data: [host(11)], total: 1 } })
    const html = await render(async state => {
      state.toggleFolder(state.visiblePersonalNodes.value[0])
      const child = state.visiblePersonalNodes.value[1]
      await state.loadBranch(child)
      await state.loadBranch(child, 2)
      expect(service.list).toHaveBeenLastCalledWith({ page: 2, limit: 20, folderId: 2 })
      state.toggleFolder(child)
      await state.loadBranch(state.unfiledNode.value)
      expect(service.list).toHaveBeenLastCalledWith({ page: 1, limit: 20, unfiled: true })
      state.toggleFolder(state.unfiledNode.value)
    })
    expect(html.match(/lab-7/g)).toHaveLength(1)
    expect(html).toContain('lab-9')
    expect(html).toContain('lab-11')
  })

  it('keeps failed searches local and clears results on reset', async () => {
    service.list.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ data: { data: [host(8)], page: 1, total: 1 } })
    const html = await render(async state => {
      await state.runSearch('lab')
      expect(state.searchError.value).toBe('terminal.sessionsNavigator.loadError')
      await state.runSearch('lab')
      expect(state.searchHosts.value.map(item => item.id)).toEqual([8])
      await state.runSearch(' ')
      expect(state.searchHosts.value).toEqual([])
      expect(state.searchError.value).toBeNull()
      state.allSearch.value = ' server '
      state.openAllHosts()
      await vi.waitFor(() => expect(state.allHosts.value).toHaveLength(1))
      expect(service.list).toHaveBeenLastCalledWith({ page: 1, limit: 25, search: 'server' })
    })
    expect(html).toContain('data-terminal-all-host-row="8"')
  })

  it('renders both retry actions when expanded folders fail and keeps the catalog error visible', async () => {
    service.list.mockRejectedValue(new Error('offline'))
    service.listVisibleByIds.mockRejectedValue(new Error('offline'))
    const html = await render(async state => {
      state.toggleFolder(state.visibleCorporateNodes.value[0])
      state.toggleFolder(state.visibleCorporateNodes.value[1])
      state.toggleFolder(state.unfiledNode.value)
      state.openAllHosts()
      await vi.waitFor(() => expect(state.allError.value).toBe('terminal.sessionsNavigator.loadError'))
    })
    expect(html.match(/data-terminal-folder-retry/g)).toHaveLength(2)
    expect(html.match(/terminal.sessionsNavigator.loadError/g)).toHaveLength(3)
    expect(html).not.toContain('data-terminal-all-host-row')
  })

  it('ignores a late search response after the user clears the field', async () => {
    const response = Promise.withResolvers<unknown>()
    service.list.mockReturnValueOnce(response.promise)
    const html = await render(async state => {
      const pending = state.runSearch('old')
      await state.runSearch('')
      response.resolve({ data: { data: [host(9)] } })
      await pending
      expect(state.searchHosts.value).toEqual([])
      expect(state.searchError.value).toBeNull()
    })
    expect(html).not.toContain('lab-9')
  })
})
