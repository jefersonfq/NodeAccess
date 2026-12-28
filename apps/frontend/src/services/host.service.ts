import api from './api'
import type { GroupPublic, HostPublic, HostQuickAccessItem, CreateHostDto, HostBulkActionHistoryResponse, HostBulkApplyDto, HostBulkApplyResponse, HostBulkPreviewDto, HostBulkPreviewResponse, HostKeyTrustEvent, TagPublic, TestConnectionDto, TestConnectionResult, TrustHostKeyDto } from '@nodeaccess/shared'
import type { Paginated } from '@nodeaccess/shared'
import { cacheTtls } from './cache-ttl.service'
import { createKeyedTimedPromiseCache, createTimedPromiseCache } from './service-cache'
import type { FolderPublic } from './folder.service'

interface HostQuery {
  page?: number
  limit?: number
  search?: string
  scope?: string
  groupId?: number
  folderId?: number
  inventoryNodeId?: number
  tagId?: number
  unfiled?: boolean
  bastionId?: number | null
  pemKeyId?: number | null
  authType?: string
  accessProtocol?: string
  operatingSystem?: string
  connectionMode?: string
}
interface HostDeleteCheck {
  canDelete: boolean
  blockers: {
    sessions: number
    sessionAudits: number
    mcpInteractiveSessions: number
  }
}
export interface HostSidebarSummary {
  all: number
  global: number
  unfiled: number
  maxHosts: number | null
  folders: Record<string, number>
  groups: Record<string, number>
  tags: Record<string, number>
}
export interface HostSidebarBootstrap {
  summary: HostSidebarSummary
  folders: FolderPublic[]
  groups: GroupPublic[]
  tags: TagPublic[]
}
type ImportHostAssociatedLinksFromOnePasswordDto = { ref: string }
type PreviewHostAssociatedLinksFromOnePasswordResponse = { links: HostPublic['associatedLinks'] }
export type HostAssociatedLinkCatalogItem = {
  host: Pick<HostPublic, 'id' | 'name' | 'ip' | 'port' | 'sshUser'>
  link: NonNullable<HostPublic['associatedLinks']>[number]
}
type UpdateHostDto = Omit<Partial<CreateHostDto>, 'folderId' | 'inventoryParentId' | 'bastionId' | 'pemKeyId' | 'onePasswordRef'> & {
  folderId?: number | null
  inventoryParentId?: number | null
  bastionId?: number | null
  pemKeyId?: number | null
  onePasswordRef?: string | null
}

const hostListCache = createKeyedTimedPromiseCache<HostQuery | undefined, { data: Paginated<HostPublic> }>(
  cacheTtls.hostsList,
  (params) => JSON.stringify({
    page: params?.page ?? 1,
    limit: params?.limit ?? 200,
    search: params?.search ?? '',
    scope: params?.scope ?? '',
    groupId: params?.groupId ?? null,
    folderId: params?.folderId ?? null,
    inventoryNodeId: params?.inventoryNodeId ?? null,
    tagId: params?.tagId ?? null,
    unfiled: params?.unfiled ?? false,
    bastionId: params?.bastionId ?? null,
    pemKeyId: params?.pemKeyId ?? null,
    authType: params?.authType ?? '',
    accessProtocol: params?.accessProtocol ?? '',
    connectionMode: params?.connectionMode ?? '',
  }),
  {
    name: 'hosts:list',
    maxEntries: 12,
    describeKey: (params?: HostQuery) => {
      const parts = [
        `page ${params?.page ?? 1}`,
        `limit ${params?.limit ?? 200}`,
      ]
      if (params?.search) parts.push(`busca "${params.search}"`)
      if (params?.scope) parts.push(`scope ${params.scope}`)
      if (params?.groupId) parts.push(`grupo ${params.groupId}`)
      if (params?.folderId) parts.push(`pasta ${params.folderId}`)
      if (params?.inventoryNodeId) parts.push(`inventário ${params.inventoryNodeId}`)
      if (params?.tagId) parts.push(`tag ${params.tagId}`)
      if (params?.unfiled) parts.push('sem pasta')
      if (params?.bastionId !== undefined) parts.push(`bastion ${params.bastionId ?? 'nenhum'}`)
      if (params?.pemKeyId !== undefined) parts.push(`pem ${params.pemKeyId ?? 'nenhuma'}`)
    if (params?.authType) parts.push(`auth ${params.authType}`)
    if (params?.accessProtocol) parts.push(`protocolo ${params.accessProtocol}`)
    if (params?.operatingSystem) parts.push(`sistema ${params.operatingSystem}`)
    if (params?.connectionMode) parts.push(`conexao ${params.connectionMode}`)
      return parts.join(' · ')
    },
  },
)
const hostDetailCache = createKeyedTimedPromiseCache<number, { data: HostPublic }>(cacheTtls.hostsDetail, (id) => String(id), { name: 'hosts:detail' })
const hostSidebarSummaryCache = createTimedPromiseCache<{ data: HostSidebarSummary }>(cacheTtls.hostsSidebarSummary, { name: 'hosts:sidebar-summary' })
const hostSidebarBootstrapCache = createTimedPromiseCache<{ data: HostSidebarBootstrap }>(cacheTtls.hostsSidebarBootstrap, { name: 'hosts:sidebar-bootstrap' })
const hostAssociatedLinksCatalogCache = createTimedPromiseCache<{ data: HostAssociatedLinkCatalogItem[] }>(cacheTtls.hostsList, { name: 'hosts:associated-links-catalog' })
const hostByIdsCache = createKeyedTimedPromiseCache<string, { data: HostPublic[] }>(
  cacheTtls.hostsByIds,
  (key) => key,
  { name: 'hosts:by-ids', maxEntries: 20 },
)
const hostQuickAccessCache = createKeyedTimedPromiseCache<string, { data: HostQuickAccessItem[] }>(
  15_000, (key) => key, { name: 'hosts:quick-access', maxEntries: 20 },
)

function isDefaultHostListQuery(params?: HostQuery): boolean {
  return (params?.page ?? 1) === 1
    && (params?.limit ?? 200) === 200
    && !params?.search
    && !params?.scope
    && !params?.groupId
    && !params?.folderId
    && !params?.inventoryNodeId
    && !params?.tagId
    && !params?.unfiled
}

async function updateDefaultHostList(record: HostPublic | null, mode: 'upsert' | 'remove'): Promise<void> {
  await hostListCache.update(undefined, (current) => {
    if (!current || !isDefaultHostListQuery(undefined) || !record) return current
    const list = current.data.data
    if (mode === 'remove') {
      return {
        data: {
          ...current.data,
          data: list.filter((item) => item.id !== record.id),
          total: Math.max(0, current.data.total - (list.some((item) => item.id === record.id) ? 1 : 0)),
        },
      }
    }

    const exists = list.some((item) => item.id === record.id)
    return {
      data: {
        ...current.data,
        data: exists
          ? list.map((item) => item.id === record.id ? record : item)
          : [record, ...list],
        total: exists ? current.data.total : current.data.total + 1,
      },
    }
  })
}

export const hostService = {
  list:           (params?: HostQuery): Promise<{ data: Paginated<HostPublic>; }> => hostListCache.get(params, () => api.get<Paginated<HostPublic>>('/hosts', { params })),
  peekList:       (params?: HostQuery): Promise<{ data: Paginated<HostPublic>; } | null> => hostListCache.getCached(params),
  getSidebarSummary: (): Promise<{ data: HostSidebarSummary; }> => hostSidebarSummaryCache.get(() => api.get<HostSidebarSummary>('/hosts/sidebar-summary')),
  getSidebarBootstrap: (): Promise<{ data: HostSidebarBootstrap; }> => hostSidebarBootstrapCache.get(() => api.get<HostSidebarBootstrap>('/hosts/sidebar-bootstrap')),
  listAssociatedLinksCatalog: (options: { fresh?: boolean } = {}): Promise<{ data: HostAssociatedLinkCatalogItem[]; }> => {
    if (options.fresh) hostAssociatedLinksCatalogCache.clear()
    return hostAssociatedLinksCatalogCache.get(() => api.get<HostAssociatedLinkCatalogItem[]>('/hosts/associated-links/catalog'))
  },
  listVisibleByIds: (ids: number[]): Promise<{ data: HostPublic[]; }> => {
    const normalized = [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0)
    const key = normalized.join(',')
    return hostByIdsCache.get(key, () => api.get<HostPublic[]>('/hosts/by-ids', { params: { ids: key } }))
  },
  listQuickAccess: (ids: number[], options: { fresh?: boolean } = {}): Promise<{ data: HostQuickAccessItem[]; }> => {
    const key = [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0).slice(0, 30).join(',')
    if (options.fresh) hostQuickAccessCache.clear(key, 'fresh')
    return hostQuickAccessCache.get(key, () => api.get<HostQuickAccessItem[]>('/hosts/quick-access', { params: { ids: key } }).then((response) => ({ ...response, data: response.data.map((item) => ({ ...item, lastAccessedAt: item.lastAccessedAt ? new Date(item.lastAccessedAt) : null })) })))
  },
  get:            (id: number): Promise<{ data: HostPublic; }>         => hostDetailCache.get(id, () => api.get<HostPublic>(`/hosts/${id}`)),
  getDeleteCheck: (id: number): ReturnType<typeof api.get<HostDeleteCheck>>         => api.get<HostDeleteCheck>(`/hosts/${id}/delete-check`),
  create:         (dto: CreateHostDto): ReturnType<typeof api.post<HostPublic>> => api.post<HostPublic>('/hosts', dto).then(async (res) => {
    hostDetailCache.set(res.data.id, { data: res.data })
    hostSidebarSummaryCache.clear('host:create')
    hostSidebarBootstrapCache.clear('host:create')
    hostAssociatedLinksCatalogCache.clear('host:create')
    hostByIdsCache.clear(undefined, 'host:create')
    await updateDefaultHostList(res.data, 'upsert')
    return res
  }),
  update:         (id: number, dto: UpdateHostDto): ReturnType<typeof api.patch<HostPublic>> => api.patch<HostPublic>(`/hosts/${id}`, dto).then(async (res) => {
    hostDetailCache.set(id, { data: res.data })
    hostListCache.clear(undefined, 'host:update')
    hostSidebarSummaryCache.clear('host:update')
    hostSidebarBootstrapCache.clear('host:update')
    hostAssociatedLinksCatalogCache.clear('host:update')
    hostByIdsCache.clear(undefined, 'host:update')
    await updateDefaultHostList(res.data, 'upsert')
    return res
  }),
  setPersonalFolder: (id: number, folderId: number | null): ReturnType<typeof api.patch<HostPublic>> => api.patch<HostPublic>(`/hosts/${id}/personal-folder`, { folderId }).then((res) => {
    hostDetailCache.set(id, { data: res.data })
    hostListCache.clear(undefined, 'host:personal-folder')
    hostSidebarSummaryCache.clear('host:personal-folder')
    hostSidebarBootstrapCache.clear('host:personal-folder')
    hostByIdsCache.clear(undefined, 'host:personal-folder')
    return res
  }),
  delete:         (id: number): ReturnType<typeof api.delete>         => api.delete(`/hosts/${id}`).then(async (res) => {
    // A listagem pode estar cacheada por pasta corporativa, grupo, tag ou busca.
    // Invalidar todas as variantes evita reapresentar o host excluído ao reconciliar a tela.
    hostListCache.clear(undefined, 'host:delete')
    await updateDefaultHostList({ id } as HostPublic, 'remove')
    hostDetailCache.clear(id, 'host:delete')
    hostSidebarSummaryCache.clear('host:delete')
    hostSidebarBootstrapCache.clear('host:delete')
    hostAssociatedLinksCatalogCache.clear('host:delete')
    hostByIdsCache.clear(undefined, 'host:delete')
    return res
  }),
  testConnection: (dto: TestConnectionDto): ReturnType<typeof api.post<TestConnectionResult>> => api.post<TestConnectionResult>('/hosts/test-connection', dto),
  trustHostKey:   (id: number, dto: TrustHostKeyDto): ReturnType<typeof api.post<HostPublic>> => api.post<HostPublic>(`/hosts/${id}/trust-host-key`, dto).then(async (res) => {
    hostDetailCache.set(id, { data: res.data })
    await updateDefaultHostList(res.data, 'upsert')
    return res
  }),
  listHostKeyHistory: (id: number): ReturnType<typeof api.get<HostKeyTrustEvent[]>> => api.get<HostKeyTrustEvent[]>(`/hosts/${id}/host-key-history`),
  previewAssociatedLinksFromOnePassword: (id: number, dto: ImportHostAssociatedLinksFromOnePasswordDto): ReturnType<typeof api.post<PreviewHostAssociatedLinksFromOnePasswordResponse>> =>
    api.post<PreviewHostAssociatedLinksFromOnePasswordResponse>(`/hosts/${id}/preview-associated-links/onepassword`, dto),
  importAssociatedLinksFromOnePassword: (id: number, dto: ImportHostAssociatedLinksFromOnePasswordDto): ReturnType<typeof api.post<HostPublic>> =>
    api.post<HostPublic>(`/hosts/${id}/import-associated-links/onepassword`, dto).then(async (res) => {
      hostDetailCache.set(id, { data: res.data })
      hostByIdsCache.clear(undefined, 'host:import-associated-links')
      hostSidebarBootstrapCache.clear('host:import-associated-links')
      hostAssociatedLinksCatalogCache.clear('host:import-associated-links')
      await updateDefaultHostList(res.data, 'upsert')
      return res
    }),
  previewBulkAction: (dto: HostBulkPreviewDto): ReturnType<typeof api.post<HostBulkPreviewResponse>> => api.post<HostBulkPreviewResponse>('/hosts/bulk/preview', dto),
  listBulkActionHistory: (): ReturnType<typeof api.get<HostBulkActionHistoryResponse>> => api.get<HostBulkActionHistoryResponse>('/hosts/bulk/history'),
  rollbackBulkAction: (historyId: number): ReturnType<typeof api.post<HostBulkApplyResponse>> => api.post<HostBulkApplyResponse>(`/hosts/bulk/history/${historyId}/rollback`).then((res) => {
    hostListCache.clear(undefined, 'host:bulk-rollback')
    hostDetailCache.clear(undefined, 'host:bulk-rollback')
    hostSidebarSummaryCache.clear('host:bulk-rollback')
    hostSidebarBootstrapCache.clear('host:bulk-rollback')
    hostAssociatedLinksCatalogCache.clear('host:bulk-rollback')
    hostByIdsCache.clear(undefined, 'host:bulk-rollback')
    return res
  }),
  applyBulkAction: (dto: HostBulkApplyDto): ReturnType<typeof api.post<HostBulkApplyResponse>> => api.post<HostBulkApplyResponse>('/hosts/bulk/apply', dto).then((res) => {
    hostListCache.clear(undefined, 'host:bulk-action')
    hostDetailCache.clear(undefined, 'host:bulk-action')
    hostSidebarSummaryCache.clear('host:bulk-action')
    hostSidebarBootstrapCache.clear('host:bulk-action')
    hostAssociatedLinksCatalogCache.clear('host:bulk-action')
    hostByIdsCache.clear(undefined, 'host:bulk-action')
    return res
  }),
  clearSidebarCaches: (reason = 'manual-sidebar-clear'): void => {
    hostSidebarSummaryCache.clear(reason)
    hostSidebarBootstrapCache.clear(reason)
    hostAssociatedLinksCatalogCache.clear(reason)
  },
  clear: (reason = 'manual-clear'): void => {
    hostListCache.clear(undefined, reason)
    hostDetailCache.clear(undefined, reason)
    hostSidebarSummaryCache.clear(reason)
    hostSidebarBootstrapCache.clear(reason)
    hostAssociatedLinksCatalogCache.clear(reason)
    hostByIdsCache.clear(undefined, reason)
  },
}
