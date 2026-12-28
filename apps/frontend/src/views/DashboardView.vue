<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { NAlert, NButton, NCard, NEmpty, NSpin, NTag, useMessage } from 'naive-ui'
import type { HostPublic, HostQuickAccessItem, InventoryNodePublic, UserDashboardSummary } from '@nodeaccess/shared'
import { useI18n } from 'vue-i18n'
import { favoriteHostIds, recentHostIds, markHostAsRecent, toggleFavoriteHost } from '@/services/host-quick-access.service'
import QuickAccessHostCard from '@/components/QuickAccessHostCard.vue'
import { hostFolderBreadcrumb } from '@/utils/host-folder-breadcrumb'
import { inventoryService } from '@/services/inventory.service'
import type { FolderPublic } from '@/services/folder.service'
import { hostService } from '@/services/host.service'
import { INVENTORY_ACL_CHANGED_EVENT, USER_ACL_MEMBERSHIP_CHANGED_EVENT, SESSION_PRESENCE_CHANGED_EVENT } from '@/services/app-events.service'
import { userDashboardService } from '@/services/user-dashboard.service'
import { resetTerminalLayout } from '@/services/terminal-layout.service'
import { useAuthStore } from '@/stores/auth'
import { useTerminalStore } from '@/stores/terminals'
import { exactRecentAccess, formatRecentAccess } from '@/utils/host-recent-access'
import HomeNumbers from '@/components/home/HomeNumbers.vue'
import HomeOpenSessions from '@/components/home/HomeOpenSessions.vue'
import HomeSteps from '@/components/home/HomeSteps.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { homeHeadline, homeSteps } from '@/services/home-story'

const router = useRouter()
const auth = useAuthStore()
const termStore = useTerminalStore()
const { t, locale } = useI18n()
const message = useMessage()

const loading = ref(true)
const error = ref<string | null>(null)
const summary = ref<UserDashboardSummary | null>(null)
const quickAccessHosts = ref<HostPublic[]>([])
const quickAccessItems = ref<HostQuickAccessItem[]>([])
const inventoryFolders = ref<InventoryNodePublic[]>([])
const personalFolders = ref<FolderPublic[]>([])
const inventoryFolderMap = computed(() => new Map(inventoryFolders.value.filter(node => node.type !== 'HOST').map(node => [node.id, node])))
const personalFolderMap = computed(() => new Map(personalFolders.value.map(node => [node.id, node])))
function quickFolderName(host: HostPublic): string | null {
  return host.inventoryParentName?.trim() || personalFolderMap.value.get(host.folderId ?? -1)?.name?.trim() || null
}
function quickFolderPath(host: HostPublic): string | null {
  const corporate = Boolean(host.inventoryParentName?.trim()) || host.inventoryParentId != null
  return hostFolderBreadcrumb(
    corporate ? host.inventoryParentId : host.folderId,
    corporate ? inventoryFolderMap.value : personalFolderMap.value,
    t('hosts.quickAccess.rootFolder'),
  )
}
async function loadQuickFolders(): Promise<void> {
  const results = await Promise.allSettled([inventoryService.list(), hostService.getSidebarBootstrap()])
  inventoryFolders.value = results[0].status === 'fulfilled' ? results[0].value.data : []
  personalFolders.value = results[1].status === 'fulfilled' ? results[1].value.data.folders : []
  hostTotal.value = results[1].status === 'fulfilled' ? results[1].value.data.summary?.all ?? null : null
}
const recentClock = ref(Date.now())
let refreshTimer: ReturnType<typeof setInterval> | null = null
let aclRefreshTimer: ReturnType<typeof setTimeout> | null = null
let summaryRequestId = 0

type UserDashboardSummaryCompat = UserDashboardSummary & {
  totalLocalAccessLast30Days?: number
  topLocalAccessLast30Days?: UserDashboardSummary['topSshTunnelsLast30Days']
}

function normalizeSummaryDates(input: UserDashboardSummaryCompat): UserDashboardSummary {
  return {
    ...input,
    totalSshTunnelsLast30Days: input.totalSshTunnelsLast30Days ?? input.totalLocalAccessLast30Days ?? 0,
    topSshTunnelsLast30Days: input.topSshTunnelsLast30Days ?? input.topLocalAccessLast30Days ?? [],
    topHostsLast30Days: (input.topHostsLast30Days ?? []).map((host) => ({
      ...host,
      lastAccessedAt: new Date(host.lastAccessedAt),
    })),
    topSnippetsLast30Days: input.topSnippetsLast30Days ?? [],
    weeklyActivityLast4Weeks: (input.weeklyActivityLast4Weeks ?? []).map((item) => ({
      ...item,
      periodStart: new Date(item.periodStart),
      periodEnd: new Date(item.periodEnd),
    })),
  }
}

const hostById = computed(() => {
  const map = new Map<number, HostPublic>()
  for (const host of quickAccessHosts.value) map.set(host.id, host)
  return map
})
const recentAccessByHostId = computed(() => new Map(quickAccessItems.value.map((item) => [item.host.id, item])))
function recentAccessLabel(hostId: number): string { const item = recentAccessByHostId.value.get(hostId); return item ? formatRecentAccess(item.lastAccessedAt, item.active, recentClock.value, locale.value) : 'Horário indisponível' }
function recentAccessTitle(hostId: number): string | undefined { return exactRecentAccess(recentAccessByHostId.value.get(hostId)?.lastAccessedAt ?? null, locale.value) }

const weeklyActivity = computed(() => summary.value?.weeklyActivityLast4Weeks ?? [])
const weeklyActivityMax = computed(() =>
  Math.max(
    1,
    ...weeklyActivity.value.map((item) => Math.max(item.sessions, item.sharedSessions)),
  ),
)
const weeklyActivityTotals = computed(() =>
  weeklyActivity.value.reduce(
    (acc, item) => ({
      sessions: acc.sessions + item.sessions,
      sharedSessions: acc.sharedSessions + item.sharedSessions,
    }),
    { sessions: 0, sharedSessions: 0 },
  ),
)
const activityCards = computed(() => [
  {
    key: 'totalSessions30d',
    label: t('userDashboard.cards.totalSessions30d'),
    value: summary.value?.totalSessionsLast30Days ?? 0,
    route: { name: 'my-activity' },
  },
  {
    key: 'uniqueHosts30d',
    label: t('userDashboard.cards.uniqueHosts30d'),
    value: summary.value?.uniqueHostsLast30Days ?? 0,
    route: { name: 'hosts' },
  },
  {
    key: 'snippets30d',
    label: t('userDashboard.cards.snippets30d'),
    value: summary.value?.totalSnippetExecutionsLast30Days ?? 0,
    route: auth.isAdmin
      ? { name: 'admin-reports-snippets' }
      : { name: 'snippets' },
  },
  {
    key: 'sshTunnel30d',
    label: t('userDashboard.cards.sshTunnel30d'),
    value: summary.value?.totalSshTunnelsLast30Days ?? 0,
    route: auth.isAdmin
      ? { name: 'admin-reports-ssh-tunnels' }
      : { name: 'forwardings' },
  },
  {
    key: 'sharedOwned30d',
    label: t('userDashboard.cards.sharedOwned30d'),
    value: summary.value?.sharedSessionsOwnedLast30Days ?? 0,
    route: { name: 'my-activity' },
  },
  {
    key: 'sharedParticipated30d',
    label: t('userDashboard.cards.sharedParticipated30d'),
    value: summary.value?.sharedSessionsParticipatedLast30Days ?? 0,
    route: { name: 'my-activity' },
  },
].filter((item) => item.value > 0))

function formatTrendPeriodLabel(start: Date, end: Date): string {
  const inclusiveEnd = new Date(end.getTime() - 1)
  return `${start.toLocaleDateString()} - ${inclusiveEnd.toLocaleDateString()}`
}

const favoriteHosts = computed(() =>
  favoriteHostIds.value
    .map((id) => hostById.value.get(id))
    .filter((host): host is HostPublic => !!host)
    .slice(0, 6),
)

const recentHosts = computed(() =>
  recentHostIds.value
    .map((id) => hostById.value.get(id))
    .filter((host): host is HostPublic => !!host)
    .slice(0, 6),
)

const hostTotal = ref<number | null>(null)
const steps = computed(() => homeSteps({
  hostTotal: hostTotal.value,
  sessions: summary.value?.totalSessionsLast30Days ?? recentHostIds.value.length,
  favorites: favoriteHostIds.value.length,
  canCreateHosts: auth.isAdmin || auth.user?.canManageHosts === true,
}))
const headline = computed(() => homeHeadline(termStore.tabs.length, recentHosts.value.length))

function returnToSession(id: string): void {
  termStore.activate(id)
  void router.push({ name: 'terminal' })
}

function canConnectHost(host: HostPublic): boolean {
  return auth.isAdmin || host.accessPermissions?.connect === true
}

function openHost(host: HostPublic): void {
  if (!canConnectHost(host)) {
    message.warning(t('hosts.inventoryAcl.connectRequired'))
    return
  }
  markHostAsRecent(host.id)
  termStore.add({
    id: host.id,
    name: host.name,
    ip: host.ip,
    port: host.port,
    authType: host.authType,
    accessProtocol: host.accessProtocol,
  })
  resetTerminalLayout()
  void router.push({ name: 'terminal' })
}

async function openTopHost(host: UserDashboardSummary['topHostsLast30Days'][number]): Promise<void> {
  if (host.hostDeleted) {
    message.warning(t('userDashboard.topHosts.deletedHostUnavailable'))
    return
  }

  let loadedHost = hostById.value.get(host.hostId)
  if (!loadedHost) {
    try {
      loadedHost = (await hostService.listVisibleByIds([host.hostId])).data[0]
    } catch {
      loadedHost = undefined
    }
  }
  if (!loadedHost || !canConnectHost(loadedHost)) {
    message.warning(t('hosts.inventoryAcl.connectRequired'))
    return
  }

  markHostAsRecent(host.hostId)
  termStore.add({
    id: host.hostId,
    name: loadedHost.name,
    ip: loadedHost.ip,
    port: loadedHost.port,
    authType: loadedHost.authType,
    accessProtocol: loadedHost.accessProtocol,
  })
  resetTerminalLayout()
  void router.push({ name: 'terminal' })
}

async function loadQuickAccessHosts(): Promise<void> {
  void loadQuickFolders()
  const ids = [...new Set([...favoriteHostIds.value, ...recentHostIds.value])]
  if (ids.length === 0) {
    quickAccessHosts.value = []
    quickAccessItems.value = []
    return
  }

  try {
    const { data } = await hostService.listQuickAccess(ids)
    quickAccessItems.value = data
    quickAccessHosts.value = data.map((item) => item.host)
  } catch {
    try {
      const { data } = await hostService.listVisibleByIds(ids)
      quickAccessItems.value = []
      quickAccessHosts.value = data
    } catch {
      quickAccessItems.value = []
      quickAccessHosts.value = []
    }
  }
}

async function load(options: { silent?: boolean } = {}): Promise<void> {
  const requestId = ++summaryRequestId
  recentClock.value = Date.now()
  if (!options.silent) loading.value = true
  error.value = null
  try {
    const { data: dashboard } = await userDashboardService.getSummary()
    if (requestId === summaryRequestId) summary.value = normalizeSummaryDates(dashboard)
  } catch {
    if (requestId === summaryRequestId) error.value = t('userDashboard.loadError')
  } finally {
    if (requestId === summaryRequestId) loading.value = false
  }
  void loadQuickAccessHosts()
}

onMounted(() => {
  void load()
  refreshTimer = setInterval(() => { void load({ silent: true }) }, 30_000)
  window.addEventListener(INVENTORY_ACL_CHANGED_EVENT, onAccessChanged)
  window.addEventListener(USER_ACL_MEMBERSHIP_CHANGED_EVENT, onAccessChanged)
  window.addEventListener(SESSION_PRESENCE_CHANGED_EVENT, onAccessChanged)
})

watch([favoriteHostIds, recentHostIds], () => {
  void loadQuickAccessHosts()
}, { deep: true })

onBeforeUnmount(() => {
  summaryRequestId += 1
  if (refreshTimer !== null) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
  if (aclRefreshTimer !== null) {
    clearTimeout(aclRefreshTimer)
    aclRefreshTimer = null
  }
  window.removeEventListener(INVENTORY_ACL_CHANGED_EVENT, onAccessChanged)
  window.removeEventListener(USER_ACL_MEMBERSHIP_CHANGED_EVENT, onAccessChanged)
  window.removeEventListener(SESSION_PRESENCE_CHANGED_EVENT, onAccessChanged)
})

function onAccessChanged(): void {
  if (aclRefreshTimer !== null) clearTimeout(aclRefreshTimer)
  aclRefreshTimer = setTimeout(() => {
    aclRefreshTimer = null
    hostService.clear('acl-realtime:dashboard')
    void load({ silent: true })
  }, 150)
}
</script>

<template>
  <div class="na-page">
    <PageHeader
      :title="$t('userDashboard.title')"
      :description="$t(`userDashboard.headline.${headline}`, { count: termStore.tabs.length }, termStore.tabs.length)"
    >
      <template #actions>
        <NButton
          :type="steps.length ? 'default' : 'primary'"
          @click="router.push({ name: 'hosts' })"
        >
          {{ $t('userDashboard.viewHosts') }}
        </NButton>
      </template>
    </PageHeader>

    <NAlert
      v-if="error"
      type="error"
      :title="error"
      class="mb-6"
    >
      <NButton
        size="small"
        @click="() => load()"
      >
        {{ $t('common.retry') }}
      </NButton>
    </NAlert>

    <div
      v-if="loading"
      class="flex justify-center py-12"
    >
      <NSpin size="large" />
    </div>

    <template v-else>
      <HomeSteps
        v-if="steps.length"
        :steps="steps"
        @go="router.push({ name: 'hosts' })"
      />
      <HomeOpenSessions
        v-if="termStore.tabs.length"
        :tabs="termStore.tabs"
        @open="returnToSession"
      />

      <NCard
        v-if="recentHosts.length || favoriteHosts.length"
        :bordered="false"
        class="na-card"
        :title="$t('userDashboard.quickAccess.title')"
      >
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <div class="mb-2 text-sm font-medium text-gray-300">
              {{ $t('userDashboard.quickAccess.recent') }}
            </div>
            <div
              v-if="recentHosts.length"
              class="space-y-2"
            >
              <QuickAccessHostCard
                v-for="host in recentHosts"
                :key="host.id"
                class="w-full"
                :host="host"
                :folder-name="quickFolderName(host)"
                :folder-path="quickFolderPath(host)"
                :protocol-label="(host.accessProtocol ?? 'ssh').toUpperCase()"
                :access-label="recentAccessLabel(host.id)"
                :access-title="recentAccessTitle(host.id)"
                :last-accessed-at="recentAccessByHostId.get(host.id)?.lastAccessedAt"
                :active="recentAccessByHostId.get(host.id)?.active"
                :disabled="!canConnectHost(host)"
                :disabled-reason="t('hosts.inventoryAcl.connectRequired')"
                @click="openHost(host)"
              />
            </div>
            <NEmpty
              v-else
              :description="$t('userDashboard.quickAccess.emptyRecent')"
              class="py-4"
            />
          </div>

          <div>
            <div class="mb-2 text-sm font-medium text-gray-300">
              {{ $t('userDashboard.quickAccess.favorites') }}
            </div>
            <div
              v-if="favoriteHosts.length"
              class="space-y-2"
            >
              <div
                v-for="host in favoriteHosts"
                :key="host.id"
                class="flex min-w-0 items-center gap-1"
              >
                <QuickAccessHostCard
                  class="min-w-0 flex-1"
                  :favorite="true"
                  :host="host"
                  :folder-name="quickFolderName(host)"
                  :folder-path="quickFolderPath(host)"
                  :protocol-label="(host.accessProtocol ?? 'ssh').toUpperCase()"
                  :access-label="recentAccessLabel(host.id)"
                  :access-title="recentAccessTitle(host.id)"
                  :last-accessed-at="recentAccessByHostId.get(host.id)?.lastAccessedAt"
                  :active="recentAccessByHostId.get(host.id)?.active"
                  :disabled="!canConnectHost(host)"
                  :disabled-reason="t('hosts.inventoryAcl.connectRequired')"
                  @click="openHost(host)"
                />
                <NButton
                  text
                  size="tiny"
                  :title="t('hosts.removeFavorite')"
                  :aria-label="t('hosts.removeFavorite') + ': ' + host.name"
                  @click="toggleFavoriteHost(host.id)"
                >
                  ×
                </NButton>
              </div>
            </div>
            <NEmpty
              v-else
              :description="$t('userDashboard.quickAccess.emptyFavorites')"
              class="py-4"
            />
          </div>
        </div>
      </NCard>

      <section
        v-if="activityCards.length"
        class="mt-6"
      >
        <h2 class="mb-3 text-[15px] font-semibold text-white">
          {{ $t('userDashboard.activity.title') }}
        </h2>
        <HomeNumbers
          :items="activityCards"
          @open="router.push($event)"
        />
      </section>

      <details
        v-if="activityCards.length"
        class="mt-4"
        data-home-details
      >
        <summary class="cursor-pointer py-2 text-sm text-gray-400">
          {{ $t('userDashboard.activity.more') }}
        </summary>
        <NCard
          :bordered="false"
          class="na-card mt-4"
        >
          <template #header>
            <div>
              <div class="text-sm font-semibold text-white">
                {{ $t('userDashboard.trend.title') }}
              </div>
              <div class="text-xs text-gray-400">
                {{ $t('userDashboard.trend.subtitle') }}
              </div>
              <div class="mt-1 text-[11px] text-gray-500">
                {{ $t('userDashboard.trend.caption') }}
              </div>
              <div class="mt-2 flex flex-wrap gap-2 text-[11px] text-gray-400">
                <NTag
                  size="small"
                  type="info"
                >
                  {{ $t('userDashboard.trend.totalSessions', { count: weeklyActivityTotals.sessions }) }}
                </NTag>
                <NTag
                  size="small"
                  type="success"
                >
                  {{ $t('userDashboard.trend.totalSharedSessions', { count: weeklyActivityTotals.sharedSessions }) }}
                </NTag>
              </div>
            </div>
          </template>

          <NEmpty
            v-if="!weeklyActivity.length"
            :description="$t('userDashboard.trend.empty')"
            class="py-8"
          />

          <div
            v-else
            class="grid grid-cols-1 gap-3 md:grid-cols-4"
          >
            <div
              v-for="item in weeklyActivity"
              :key="item.periodStart.toISOString()"
              class="na-item rounded-lg border px-4 py-4"
            >
              <div class="text-xs uppercase tracking-[0.14em] text-gray-500">
                {{ $t('userDashboard.trend.periodOf', { date: $d(item.periodStart, 'short') }) }}
              </div>
              <div class="mt-1 text-[11px] text-gray-500">
                {{ formatTrendPeriodLabel(item.periodStart, item.periodEnd) }}
              </div>
              <div class="mt-3 space-y-3">
                <div>
                  <div class="mb-1 flex items-center justify-between text-xs text-gray-400">
                    <span>{{ $t('userDashboard.trend.sessions') }}</span>
                    <span>{{ item.sessions }}</span>
                  </div>
                  <div class="na-code h-2 overflow-hidden rounded-full">
                    <div
                      class="h-full rounded-full bg-blue-500"
                      :style="{ width: `${Math.max(8, (item.sessions / weeklyActivityMax) * 100)}%` }"
                    />
                  </div>
                  <div class="mt-1 text-[11px] text-gray-500">
                    {{ $t('userDashboard.trend.sessionsHelp') }}
                  </div>
                </div>
                <div>
                  <div class="mb-1 flex items-center justify-between text-xs text-gray-400">
                    <span>{{ $t('userDashboard.trend.sharedSessions') }}</span>
                    <span>{{ item.sharedSessions }}</span>
                  </div>
                  <div class="na-code h-2 overflow-hidden rounded-full">
                    <div
                      class="h-full rounded-full bg-emerald-500"
                      :style="{ width: `${Math.max(8, (item.sharedSessions / weeklyActivityMax) * 100)}%` }"
                    />
                  </div>
                  <div class="mt-1 text-[11px] text-gray-500">
                    {{ $t('userDashboard.trend.sharedSessionsHelp') }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </NCard>

        <NCard
          :bordered="false"
          class="na-card mt-4"
        >
          <template #header>
            <div class="flex items-center justify-between gap-3">
              <div>
                <div class="text-sm font-semibold text-white">
                  {{ $t('userDashboard.topHosts.title') }}
                </div>
                <div class="text-xs text-gray-400">
                  {{ $t('userDashboard.topHosts.subtitle') }}
                </div>
              </div>
              <NButton
                text
                size="small"
                @click="router.push({ name: 'hosts' })"
              >
                {{ $t('userDashboard.viewHosts') }}
              </NButton>
            </div>
          </template>

          <NEmpty
            v-if="!summary?.topHostsLast30Days.length"
            :description="$t('userDashboard.topHosts.empty')"
            class="py-8"
          />

          <div
            v-else
            class="space-y-3"
          >
            <button
              v-for="host in summary?.topHostsLast30Days"
              :key="`top-${host.hostId}`"
              type="button"
              :class="[
                'na-item w-full rounded-lg border px-4 py-3 text-left transition-colors',
                host.hostDeleted
                  ? 'cursor-not-allowed opacity-80'
                  : 'na-item-hover',
              ]"
              :aria-disabled="host.hostDeleted"
              @click="openTopHost(host)"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <div class="truncate text-sm font-medium text-white">
                    {{ host.hostName }}
                  </div>
                  <div class="truncate text-xs font-mono text-gray-500">
                    {{ host.hostIp }}
                  </div>
                  <NTag
                    v-if="host.hostDeleted"
                    size="small"
                    type="warning"
                    class="mt-1"
                  >
                    {{ $t('hosts.messages.hostDeleted') }}
                  </NTag>
                </div>
                <NTag
                  size="small"
                  type="info"
                >
                  {{ $t('userDashboard.topHosts.accessCount', { count: host.accessCount }) }}
                </NTag>
              </div>
              <div class="na-code mt-2 h-2 overflow-hidden rounded-full">
                <div
                  class="h-full rounded-full bg-blue-500"
                  :style="{ width: `${Math.max(18, (host.accessCount / Math.max(...(summary?.topHostsLast30Days.map((item) => item.accessCount) ?? [1]))) * 100)}%` }"
                />
              </div>
              <div class="mt-2 text-xs text-gray-500">
                {{ $t('userDashboard.topHosts.lastAccessed', { date: $d(host.lastAccessedAt, 'short') }) }}
              </div>
              <div
                v-if="host.hostDeleted"
                class="mt-2 text-xs text-amber-300/80"
              >
                {{ $t('userDashboard.topHosts.deletedHostHint') }}
              </div>
            </button>
          </div>
        </NCard>

        <div class="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
          <NCard
            :bordered="false"
            class="na-card"
          >
            <template #header>
              <div>
                <div class="text-sm font-semibold text-white">
                  {{ $t('userDashboard.snippets.title') }}
                </div>
                <div class="text-xs text-gray-400">
                  {{ $t('userDashboard.snippets.subtitle') }}
                </div>
              </div>
            </template>

            <NEmpty
              v-if="!summary?.topSnippetsLast30Days.length"
              :description="$t('userDashboard.snippets.empty')"
              class="py-8"
            />

            <div
              v-else
              class="space-y-3"
            >
              <div
                v-for="snippet in summary?.topSnippetsLast30Days"
                :key="`snippet-${snippet.snippetId}`"
                class="na-item rounded-lg border px-4 py-3"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="truncate text-sm font-medium text-white">
                      {{ snippet.snippetName }}
                    </div>
                  </div>
                  <NTag
                    size="small"
                    type="success"
                  >
                    {{ $t('userDashboard.snippets.usageCount', { count: snippet.usageCount }) }}
                  </NTag>
                </div>
              </div>
            </div>
          </NCard>

          <NCard
            :bordered="false"
            class="na-card"
          >
            <template #header>
              <div>
                <div class="text-sm font-semibold text-white">
                  {{ $t('userDashboard.sshTunnel.title') }}
                </div>
                <div class="text-xs text-gray-400">
                  {{ $t('userDashboard.sshTunnel.subtitle') }}
                </div>
              </div>
            </template>

            <NEmpty
              v-if="!(summary?.topSshTunnelsLast30Days?.length ?? 0)"
              :description="$t('userDashboard.sshTunnel.empty')"
              class="py-8"
            />

            <div
              v-else
              class="space-y-3"
            >
              <div
                v-for="forwarding in summary?.topSshTunnelsLast30Days ?? []"
                :key="`web-${forwarding.forwardingId}`"
                class="na-item rounded-lg border px-4 py-3"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="truncate text-sm font-medium text-white">
                      {{ forwarding.label }}
                    </div>
                    <div class="truncate text-xs text-gray-500">
                      {{ forwarding.hostName }}
                    </div>
                  </div>
                  <NTag
                    size="small"
                    type="warning"
                  >
                    {{ $t('userDashboard.sshTunnel.usageCount', { count: forwarding.usageCount }) }}
                  </NTag>
                </div>
              </div>
            </div>
          </NCard>
        </div>
      </details>
    </template>
  </div>
</template>
