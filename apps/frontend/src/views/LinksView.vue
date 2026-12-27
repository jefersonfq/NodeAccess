<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NDescriptions, NDescriptionsItem, NInput, NModal, NPagination, NSelect, NSpin, useDialog, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { resolveHostLinkTemplate, type AdminLogPublic, type HostAssociatedLink } from '@nodeaccess/shared'
import { hostService, type HostAssociatedLinkCatalogItem } from '@/services/host.service'
import { hostLinkService, type HostLinkListItem } from '@/services/host-link.service'
import { sharedSessionService, type SharedSessionListItem } from '@/services/shared-session.service'
import { logsService } from '@/services/logs.service'
import LinkHelp from '@/components/links/LinkHelp.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadProblem from '@/components/ui/LoadProblem.vue'
import { useLoadState } from '@/composables/useLoadState'
import { actionErrorKey } from '@/services/action-error'
import HelpButton from '@/components/ui/HelpButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import RowMenu from '@/components/ui/RowMenu.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import type { RowAction } from '@/components/ui/row-menu'

const { d, t } = useI18n()
const router = useRouter()
const message = useMessage()
const dialog = useDialog()

type HostLinkCatalogItem = {
  key: string
  host: HostAssociatedLinkCatalogItem['host']
  link: HostAssociatedLink
  resolvedUrl: string
}

const loading = ref(false)
const temporaryLoading = ref(false)
const tab = ref<'shortcuts' | 'temporary'>('shortcuts')
const { failed: loadError, loadedAt, succeed, fail } = useLoadState(() => load(true))
const { failed: temporaryError, loadedAt: temporaryLoadedAt, succeed: temporarySucceed, fail: temporaryFail } = useLoadState(() => loadTemporaryLinks())
const search = ref('')
const temporarySearch = ref('')
const temporaryTypeFilter = ref<'all' | 'public_once' | 'authenticated' | 'live'>('all')
const temporaryStatusFilter = ref<'all' | 'active' | 'used' | 'expired' | 'revoked' | 'ended'>('all')
const pageSizeOptions = [12, 24, 48]
const temporaryPage = ref(1)
const temporaryPageSize = ref(12)
const shortcutPage = ref(1)
const shortcutPageSize = ref(12)
const catalogItems = ref<HostAssociatedLinkCatalogItem[]>([])
const hostLinks = ref<HostLinkListItem[]>([])
const sharedSessions = ref<SharedSessionListItem[]>([])
const selectedTemporaryLink = ref<TemporaryLinkRow | null>(null)
const detailLogs = ref<AdminLogPublic[]>([])
const detailLogsLoading = ref(false)
const detailLogsError = ref(false)

async function load(fresh = false): Promise<void> {
  loading.value = true
  try {
    const { data } = await hostService.listAssociatedLinksCatalog({ fresh })
    catalogItems.value = data
    succeed()
  } catch {
    fail()
  } finally {
    loading.value = false
  }
}

onMounted(() => load())
onMounted(loadTemporaryLinks)

const links = computed<HostLinkCatalogItem[]>(() =>
  catalogItems.value.map((item, index) => ({
    key: `${item.host.id}-${item.link.id ?? index}-${item.link.label}`,
    host: item.host,
    link: item.link,
    resolvedUrl: resolveHostLinkTemplate(item.link.urlTemplate, {
      id: item.host.id,
      name: item.host.name,
      ip: item.host.ip,
      port: item.host.port,
      sshUser: item.host.sshUser,
    }),
  })),
)

const filteredLinks = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return links.value
  return links.value.filter((item) =>
    item.link.label.toLowerCase().includes(q)
    || item.host.name.toLowerCase().includes(q)
    || item.host.ip.toLowerCase().includes(q)
    || item.resolvedUrl.toLowerCase().includes(q)
    || (item.link.sourceProvider ?? '').toLowerCase().includes(q),
  )
})

const paginatedLinks = computed(() => {
  const start = (shortcutPage.value - 1) * shortcutPageSize.value
  return filteredLinks.value.slice(start, start + shortcutPageSize.value)
})

type TemporaryLinkKind = 'public_once' | 'authenticated' | 'live'
type TemporaryLinkStatus = 'active' | 'used' | 'expired' | 'revoked' | 'ended'

type TemporaryLinkRow = {
  key: string
  kind: TemporaryLinkKind
  id: number
  hostId: number
  hostName: string
  hostIp?: string | null
  createdBy: string
  createdAt: string
  expiresAt: string
  status: TemporaryLinkStatus
  activeCount: number
  pinRequired: boolean
  pin: string | null
  url: string | null
}

async function loadTemporaryLinks(): Promise<void> {
  temporaryLoading.value = true
  try {
    const [hostLinksRes, sharedSessionsRes] = await Promise.all([
      hostLinkService.listTemporary(),
      sharedSessionService.list(),
    ])
    hostLinks.value = hostLinksRes.data
    sharedSessions.value = sharedSessionsRes.data
    temporarySucceed()
  } catch {
    temporaryFail()
  } finally {
    temporaryLoading.value = false
  }
}

function resolveTemporaryStatus(status: TemporaryLinkStatus, expiresAt: string): TemporaryLinkStatus {
  if (status === 'active' && new Date(expiresAt).getTime() <= Date.now()) return 'expired'
  return status
}

const temporaryLinks = computed<TemporaryLinkRow[]>(() => [
  ...hostLinks.value.map((item) => ({
    key: `host-link-${item.id}`,
    kind: item.type,
    id: item.id,
    hostId: item.hostId,
    hostName: item.hostName ?? `Host #${item.hostId}`,
    hostIp: item.hostIp ?? null,
    createdBy: item.createdBy.name,
    createdAt: item.createdAt,
    expiresAt: item.expiresAt,
    status: resolveTemporaryStatus(item.status, item.expiresAt),
    activeCount: item.activeSessions,
    pinRequired: item.pinRequired,
    pin: item.pin,
    url: item.url,
  })),
  ...sharedSessions.value.map((item) => ({
    key: `shared-session-${item.id}`,
    kind: 'live' as const,
    id: item.id,
    hostId: item.hostId,
    hostName: item.hostName,
    hostIp: null,
    createdBy: item.owner.name,
    createdAt: item.createdAt,
    expiresAt: item.expiresAt,
    status: resolveTemporaryStatus(item.status === 'ended' ? 'ended' : item.status, item.expiresAt),
    activeCount: item.activeParticipants,
    pinRequired: false,
    pin: null,
    url: item.url,
  })),
].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()))

const filteredTemporaryLinks = computed(() => {
  const q = temporarySearch.value.trim().toLowerCase()
  return temporaryLinks.value.filter((item) => {
    if (temporaryTypeFilter.value !== 'all' && item.kind !== temporaryTypeFilter.value) return false
    if (temporaryStatusFilter.value !== 'all' && item.status !== temporaryStatusFilter.value) return false
    if (!q) return true
    return item.hostName.toLowerCase().includes(q)
      || (item.hostIp ?? '').toLowerCase().includes(q)
      || item.createdBy.toLowerCase().includes(q)
      || String(item.id).includes(q)
  })
})

const paginatedTemporaryLinks = computed(() => {
  const start = (temporaryPage.value - 1) * temporaryPageSize.value
  return filteredTemporaryLinks.value.slice(start, start + temporaryPageSize.value)
})

watch([search, filteredLinks], () => { shortcutPage.value = 1 })
watch([temporarySearch, temporaryTypeFilter, temporaryStatusFilter, filteredTemporaryLinks], () => { temporaryPage.value = 1 })

const tabOptions = computed(() => [
  { value: 'shortcuts' as const, label: `${t('linksPage.tabs.shortcuts')} (${links.value.length})` },
  { value: 'temporary' as const, label: `${t('linksPage.tabs.temporary')} (${temporaryLinks.value.length})` },
])
const kindOptions = computed(() => [
  { label: t('linksPage.kind.all'), value: 'all' },
  ...(['public_once', 'authenticated', 'live'] as const).map((value) => ({ label: t(`linksPage.kind.${value}`), value })),
])
const statusOptions = computed(() => [
  { label: t('linksPage.temporaryStatus.all'), value: 'all' },
  ...(['active', 'used', 'expired', 'revoked', 'ended'] as const).map((value) => ({ label: t(`linksPage.temporaryStatus.${value}`), value })),
])
const temporaryNarrowed = computed(() => !!temporarySearch.value.trim() || temporaryTypeFilter.value !== 'all' || temporaryStatusFilter.value !== 'all')
function clearTemporaryFilters(): void {
  temporarySearch.value = ''
  temporaryTypeFilter.value = 'all'
  temporaryStatusFilter.value = 'all'
}

function shortcutActions(): RowAction[] {
  return [{ key: 'copy', label: t('linksPage.copyAddress') }, { key: 'host', label: t('linksPage.goToHost') }]
}
function runShortcutAction(key: string, item: HostLinkCatalogItem): void {
  if (key === 'copy') void copyLink(item)
  else goToHost(item.host.id)
}
function temporaryActions(item: TemporaryLinkRow): RowAction[] {
  return [
    { key: 'details', label: t('linksPage.details.open') },
    ...(item.url ? [{ key: 'copy', label: t('linksPage.copyAddress') }] : []),
    ...(item.pin ? [{ key: 'pin', label: t('linksPage.copyPin') }] : []),
    ...(canRevokeTemporaryLink(item) ? [{ key: 'revoke', label: t('linksPage.revoke.action'), danger: true }] : []),
  ]
}
function runTemporaryAction(key: string, item: TemporaryLinkRow): void {
  if (key === 'details') void openTemporaryDetails(item)
  else if (key === 'copy' && item.url) void copyTemporaryUrl(item.url)
  else if (key === 'pin' && item.pin) void copyPin(item.pin)
  else if (key === 'revoke') {
    dialog.warning({
      title: t('linksPage.revoke.title'),
      content: t('linksPage.revoke.content', { host: item.hostName }),
      positiveText: t('linksPage.revoke.action'),
      negativeText: t('common.cancel'),
      onPositiveClick: () => revokeTemporaryLink(item),
    })
  }
}
function usage(item: TemporaryLinkRow): string {
  if (item.kind === 'public_once') return t('linksPage.usage.sessions', { count: item.activeCount }, item.activeCount)
  if (item.kind === 'live') return t('linksPage.usage.people', { count: item.activeCount }, item.activeCount)
  return '-'
}
async function copyText(value: string, done: string): Promise<void> {
  try { await navigator.clipboard.writeText(value); message.success(done) }
  catch { message.error(t('linksPage.copyError')) }
}

function canRevokeTemporaryLink(item: TemporaryLinkRow): boolean {
  if (item.kind === 'live') return item.status === 'active'
  return item.status === 'active' || item.activeCount > 0
}

async function revokeTemporaryLink(item: TemporaryLinkRow): Promise<void> {
  try {
    await (item.kind === 'live' ? sharedSessionService.revoke(item.id) : hostLinkService.revoke(item.id))
    message.success(t('linksPage.revoke.done'))
  } catch (error) {
    message.error(t(actionErrorKey(error) ?? 'linksPage.revoke.error'))
  }
  await loadTemporaryLinks()
}

function copyPin(pin: string): Promise<void> { return copyText(pin, t('linksPage.pinCopied')) }
function copyTemporaryUrl(url: string): Promise<void> { return copyText(url, t('linksPage.copied')) }

function detailTargetType(item: TemporaryLinkRow): string {
  return item.kind === 'live' ? 'SharedSession' : 'HostLink'
}

function detailTargetLabel(log: AdminLogPublic): string {
  if (log.targetType === 'Session') return t('linksPage.target.session', { id: log.targetId })
  if (log.targetType === 'SharedSession') return t('linksPage.target.share', { id: log.targetId })
  if (log.targetType === 'HostLink') return t('linksPage.target.link', { id: log.targetId })
  return `${log.targetType} #${log.targetId}`
}

function formatLogAction(action: string): string {
  return action
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (char) => char.toUpperCase())
}

function parseLogDetails(details?: string | null): Record<string, unknown> | null {
  if (!details) return null
  try {
    const parsed = JSON.parse(details) as unknown
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null
  } catch {
    return null
  }
}

function logDetailSummary(log: AdminLogPublic): string {
  const details = parseLogDetails(log.details)
  if (!details) return log.details ?? '-'
  const entries = Object.entries(details)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .slice(0, 4)
  return entries.length
    ? entries.map(([key, value]) => `${key}: ${String(value)}`).join(' | ')
    : '-'
}

function isJitSessionLogForLink(log: AdminLogPublic, linkId: number): boolean {
  const details = parseLogDetails(log.details)
  return Number(details?.jitLinkId) === linkId
}

function mergeRecentLogs(logGroups: AdminLogPublic[][], limit = 12): AdminLogPublic[] {
  const byId = new Map<number, AdminLogPublic>()
  for (const log of logGroups.flat()) {
    byId.set(log.id, log)
  }
  return [...byId.values()]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit)
}

async function openTemporaryDetails(item: TemporaryLinkRow): Promise<void> {
  selectedTemporaryLink.value = item
  detailLogs.value = []
  detailLogsLoading.value = true
  detailLogsError.value = false
  try {
    const baseLogsRequest = logsService.listAdmin({
      targetType: detailTargetType(item),
      targetId: item.id,
      page: 1,
      limit: 8,
    })
    if (item.kind !== 'public_once') {
      const { data } = await baseLogsRequest
      detailLogs.value = data.data
      return
    }

    const [baseLogs, sessionLogs] = await Promise.all([
      baseLogsRequest,
      logsService.listAdmin({
        targetType: 'Session',
        search: `"jitLinkId":${item.id}`,
        page: 1,
        limit: 12,
      }),
    ])
    detailLogs.value = mergeRecentLogs([
      baseLogs.data.data,
      sessionLogs.data.data.filter((log) => isJitSessionLogForLink(log, item.id)),
    ])
  } catch {
    detailLogsError.value = true
  } finally {
    detailLogsLoading.value = false
  }
}

function sourceTypeLabel(link: HostAssociatedLink): string {
  if (link.sourceType === 'integration') return t('linksPage.source.integration')
  if (link.sourceType === 'derived') return t('linksPage.source.derived')
  return t('linksPage.source.manual')
}

/** Where the address came from. Manual links need no note; a stale or broken sync does. */
function sourceNote(link: HostAssociatedLink): { text: string; tone: 'warning' | 'danger' | 'neutral' } | null {
  const provider = link.sourceProvider === 'onepassword' ? '1Password' : link.sourceProvider
  const origin = provider ?? sourceTypeLabel(link)
  if (link.sourceStatus === 'error') return { text: t('linksPage.sourceNote.error', { origin }), tone: 'danger' }
  if (link.sourceStatus === 'stale') return { text: t('linksPage.sourceNote.stale', { origin }), tone: 'warning' }
  return link.sourceType === 'manual' ? null : { text: t('linksPage.sourceNote.synced', { origin }), tone: 'neutral' }
}

function openLink(item: HostLinkCatalogItem): void {
  const target = item.link.openMode === 'same_tab' ? '_self' : '_blank'
  window.open(item.resolvedUrl, target, target === '_blank' ? 'noopener,noreferrer' : undefined)
}

function copyLink(item: HostLinkCatalogItem): Promise<void> { return copyText(item.resolvedUrl, t('linksPage.copied')) }

function goToHost(hostId: number): void {
  void router.push({ name: 'hosts', query: { hostId: String(hostId) } })
}
</script>

<template>
  <div class="links-page">
    <PageHeader
      :title="$t('linksPage.title')"
      :description="$t('linksPage.subtitle')"
    >
      <template #help>
        <HelpButton :title="$t('linksPage.title')">
          <LinkHelp />
        </HelpButton>
      </template>
    </PageHeader>

    <SegmentedControl
      v-model="tab"
      :options="tabOptions"
      :label="$t('linksPage.title')"
    />

    <section
      v-if="tab === 'shortcuts'"
      :aria-label="$t('linksPage.tabs.shortcuts')"
    >
      <div class="links-tools">
        <NInput
          v-if="links.length > 0"
          v-model:value="search"
          clearable
          :placeholder="$t('linksPage.search')"
          :input-props="{ 'aria-label': $t('linksPage.search') }"
        />
        <NButton
          quaternary
          :loading="loading"
          @click="load(true)"
        >
          {{ $t('linksPage.refresh') }}
        </NButton>
      </div>
      <LoadProblem
        v-if="loadError"
        :loaded-at="loadedAt"
        :loading="loading"
        @retry="load(true)"
      />
      <NSpin
        v-if="loadedAt || !loadError"
        :show="loading && !loadedAt"
      >
        <EmptyState
          v-if="filteredLinks.length === 0 && !loading"
          :title="search ? $t('linksPage.noResults') : $t('linksPage.empty')"
          :description="search ? $t('linksPage.noResultsHint') : $t('linksPage.emptyHint')"
        >
          <NButton
            v-if="search"
            @click="search = ''"
          >
            {{ $t('linksPage.clearSearch') }}
          </NButton>
          <NButton
            v-else
            @click="router.push({ name: 'hosts' })"
          >
            {{ $t('linksPage.openHosts') }}
          </NButton>
        </EmptyState>
        <ul
          v-else
          class="links-grid"
        >
          <li
            v-for="item in paginatedLinks"
            :key="item.key"
            class="link-card"
            data-link-card
          >
            <div class="link-card__head">
              <button
                type="button"
                class="link-card__open"
                :title="$t('linksPage.openTitle', { label: item.link.label })"
                @click="openLink(item)"
              >
                {{ item.link.label }}
              </button>
              <RowMenu
                class="link-card__menu"
                :name="item.link.label"
                :actions="shortcutActions()"
                @select="(key: string) => runShortcutAction(key, item)"
              />
            </div>
            <p>{{ item.host.name }}</p>
            <p class="link-card__url">
              {{ item.resolvedUrl }}
            </p>
            <StatusLabel
              v-if="sourceNote(item.link)"
              class="text-xs"
              :tone="sourceNote(item.link)!.tone"
            >
              {{ sourceNote(item.link)!.text }}
            </StatusLabel>
          </li>
        </ul>
        <div
          v-if="filteredLinks.length > pageSizeOptions[0]"
          class="mt-4 flex justify-end"
        >
          <NPagination
            v-model:page="shortcutPage"
            v-model:page-size="shortcutPageSize"
            :item-count="filteredLinks.length"
            :page-sizes="pageSizeOptions"
            show-size-picker
            size="small"
          />
        </div>
      </NSpin>
    </section>

    <section
      v-else
      :aria-label="$t('linksPage.tabs.temporary')"
    >
      <div class="links-tools">
        <template v-if="temporaryLinks.length > 0">
          <NInput
            v-model:value="temporarySearch"
            clearable
            :placeholder="$t('linksPage.temporarySearch')"
            :input-props="{ 'aria-label': $t('linksPage.temporarySearch') }"
          />
          <NSelect
            v-model:value="temporaryTypeFilter"
            class="links-tools__select"
            :aria-label="$t('linksPage.kind.all')"
            :options="kindOptions"
          />
          <NSelect
            v-model:value="temporaryStatusFilter"
            class="links-tools__select"
            :aria-label="$t('linksPage.temporaryStatus.all')"
            :options="statusOptions"
          />
        </template>
        <NButton
          quaternary
          :loading="temporaryLoading"
          @click="loadTemporaryLinks"
        >
          {{ $t('linksPage.refresh') }}
        </NButton>
      </div>
      <LoadProblem
        v-if="temporaryError"
        :loaded-at="temporaryLoadedAt"
        :loading="temporaryLoading"
        @retry="loadTemporaryLinks"
      />
      <NSpin
        v-if="temporaryLoadedAt || !temporaryError"
        :show="temporaryLoading && !temporaryLoadedAt"
      >
        <EmptyState
          v-if="filteredTemporaryLinks.length === 0 && !temporaryLoading"
          :title="temporaryNarrowed ? $t('linksPage.temporaryNoResults') : $t('linksPage.temporaryEmpty')"
          :description="temporaryNarrowed ? $t('linksPage.noResultsHint') : $t('linksPage.temporaryEmptyHint')"
        >
          <NButton
            v-if="temporaryNarrowed"
            @click="clearTemporaryFilters"
          >
            {{ $t('linksPage.clearSearch') }}
          </NButton>
        </EmptyState>
        <div
          v-else
          class="links-table"
        >
          <table>
            <thead>
              <tr>
                <th
                  v-for="column in ['host', 'kind', 'status', 'expires', 'usage', 'createdBy']"
                  :key="column"
                  scope="col"
                >
                  {{ $t(`linksPage.columns.${column}`) }}
                </th>
                <th
                  scope="col"
                  :aria-label="$t('common.actions')"
                />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in paginatedTemporaryLinks"
                :key="item.key"
                data-temporary-link
              >
                <td>
                  <button
                    type="button"
                    class="links-table__host"
                    @click="openTemporaryDetails(item)"
                  >
                    {{ item.hostName }}
                  </button>
                </td>
                <td>{{ $t(`linksPage.kind.${item.kind}`) }}</td>
                <td>
                  <StatusLabel :tone="item.status === 'active' ? 'success' : 'neutral'">
                    {{ $t(`linksPage.temporaryStatus.${item.status}`) }}
                  </StatusLabel>
                </td>
                <td>{{ d(new Date(item.expiresAt), 'short') }}</td>
                <td>{{ usage(item) }}</td>
                <td>{{ item.createdBy }}</td>
                <td class="text-right">
                  <RowMenu
                    :name="`${$t(`linksPage.kind.${item.kind}`)}, ${item.hostName}`"
                    :actions="temporaryActions(item)"
                    @select="(key: string) => runTemporaryAction(key, item)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div
          v-if="filteredTemporaryLinks.length > pageSizeOptions[0]"
          class="mt-4 flex justify-end"
        >
          <NPagination
            v-model:page="temporaryPage"
            v-model:page-size="temporaryPageSize"
            :item-count="filteredTemporaryLinks.length"
            :page-sizes="pageSizeOptions"
            show-size-picker
            size="small"
          />
        </div>
      </NSpin>
    </section>

    <NModal
      :show="!!selectedTemporaryLink"
      preset="card"
      style="width:min(680px, calc(100vw - 32px))"
      :title="$t('linksPage.details.title')"
      :bordered="false"
      @update:show="(value) => { if (!value) selectedTemporaryLink = null }"
    >
      <template v-if="selectedTemporaryLink">
        <NDescriptions
          size="small"
          label-placement="left"
          :column="1"
        >
          <NDescriptionsItem :label="$t('linksPage.columns.host')">
            {{ selectedTemporaryLink.hostName }}<template v-if="selectedTemporaryLink.hostIp">
              · {{ selectedTemporaryLink.hostIp }}
            </template>
          </NDescriptionsItem>
          <NDescriptionsItem :label="$t('linksPage.columns.kind')">
            {{ $t(`linksPage.kind.${selectedTemporaryLink.kind}`) }} · #{{ selectedTemporaryLink.id }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="$t('linksPage.columns.status')">
            <StatusLabel :tone="selectedTemporaryLink.status === 'active' ? 'success' : 'neutral'">
              {{ $t(`linksPage.temporaryStatus.${selectedTemporaryLink.status}`) }}
            </StatusLabel>
          </NDescriptionsItem>
          <NDescriptionsItem :label="$t('linksPage.columns.createdBy')">
            {{ selectedTemporaryLink.createdBy }}, {{ d(new Date(selectedTemporaryLink.createdAt), 'short') }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="$t('linksPage.columns.expires')">
            {{ d(new Date(selectedTemporaryLink.expiresAt), 'short') }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="$t('linksPage.columns.usage')">
            {{ usage(selectedTemporaryLink) }}
          </NDescriptionsItem>
          <NDescriptionsItem :label="$t('linksPage.details.address')">
            <div
              v-if="selectedTemporaryLink.url"
              class="flex flex-wrap items-center gap-2"
            >
              <span class="break-all font-mono text-xs">{{ selectedTemporaryLink.url }}</span>
              <NButton
                size="tiny"
                @click="copyTemporaryUrl(selectedTemporaryLink.url)"
              >
                {{ $t('linksPage.copy') }}
              </NButton>
            </div>
            <span v-else>{{ $t('linksPage.details.addressHidden') }}</span>
          </NDescriptionsItem>
          <NDescriptionsItem
            v-if="selectedTemporaryLink.pinRequired || selectedTemporaryLink.pin"
            label="PIN"
          >
            <div
              v-if="selectedTemporaryLink.pin"
              class="flex items-center gap-2"
            >
              <span class="font-mono">{{ selectedTemporaryLink.pin }}</span>
              <NButton
                size="tiny"
                @click="copyPin(selectedTemporaryLink.pin)"
              >
                {{ $t('linksPage.copyPin') }}
              </NButton>
            </div>
            <span v-else>{{ $t('linksPage.details.pinRequired') }}</span>
          </NDescriptionsItem>
        </NDescriptions>

        <h3 class="links-history__title">
          {{ $t('linksPage.details.history') }}
        </h3>
        <NSpin :show="detailLogsLoading">
          <p
            v-if="detailLogsError || detailLogs.length === 0"
            class="links-history__empty"
          >
            {{ detailLogsError ? $t('linksPage.details.historyError') : $t('linksPage.details.historyEmpty') }}
          </p>
          <ul
            v-else
            class="links-history"
          >
            <li
              v-for="log in detailLogs"
              :key="log.id"
            >
              <strong>{{ formatLogAction(log.action) }}</strong>
              <span>{{ d(new Date(log.timestamp), 'short') }} · {{ log.adminName }} · {{ detailTargetLabel(log) }}</span>
              <span>{{ logDetailSummary(log) }}</span>
            </li>
          </ul>
        </NSpin>
      </template>
    </NModal>
  </div>
</template>

<style scoped>
.links-page { max-width: calc(80rem + 48px); padding: 24px; }
.links-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; margin: 16px 0; }
.links-tools > :deep(.n-input) { flex: 1 1 240px; width: auto; }
.links-tools__select { flex: 0 1 180px; }
.links-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
.link-card { position: relative; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 12px 12px 14px 16px; border: 1px solid var(--na-border); border-radius: 10px; background: var(--na-surface); color: var(--na-text-muted); font-size: 13px; }
.link-card:hover { border-color: var(--na-border-strong); }
.link-card:has(.link-card__open:focus-visible) { outline: 2px solid var(--na-accent); outline-offset: 2px; }
.link-card p { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.link-card__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
/* The whole card opens the link; the menu stays above this layer. */
.link-card__open { min-width: 0; overflow: hidden; color: var(--na-text-strong); font-size: 15px; font-weight: 600; text-align: left; text-overflow: ellipsis; white-space: nowrap; outline: none; }
.link-card__open::after { position: absolute; inset: 0; border-radius: inherit; content: ''; }
.link-card__menu { position: relative; z-index: 1; }
.link-card__url { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; }
.links-table { overflow-x: auto; border: 1px solid var(--na-border); border-radius: 10px; background: var(--na-surface); }
.links-table table { width: 100%; min-width: 760px; border-collapse: collapse; font-size: 13px; text-align: left; }
.links-table th { padding: 10px 16px; color: var(--na-text-muted); font-size: 12px; font-weight: 500; }
.links-table td { padding: 8px 16px; border-top: 1px solid var(--na-border); }
.links-table__host { color: var(--na-text-strong); font-weight: 500; text-align: left; }
.links-table__host:hover { color: var(--na-accent); }
.links-table__host:focus-visible { outline: 2px solid var(--na-accent); outline-offset: 2px; }
.links-history__title { margin: 20px 0 8px; color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.links-history__empty { margin: 0; color: var(--na-text-muted); }
.links-history { margin: 0; padding: 0; list-style: none; }
.links-history li { display: flex; flex-direction: column; padding: 8px 0; border-top: 1px solid var(--na-border); color: var(--na-text-muted); font-size: 12px; overflow-wrap: anywhere; }
.links-history strong { color: var(--na-text); font-size: 13px; font-weight: 500; }
@media (max-width: 640px) { .links-page { padding: 16px; } .links-tools__select { flex: 1 1 140px; } }
</style>
