<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { NAlert, NButton, NInput, NModal, NSelect, NSpin, NTag, useDialog, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { agentService, type AgentInfo, type AgentDownloadInfo, type AgentMode, type AgentType } from '@/services/agent.service'
import { featuresService } from '@/services/features.service'
import { hostService } from '@/services/host.service'
import { useAuthStore } from '@/stores/auth'
import type { HostPublic, TestConnectionResult } from '@nodeaccess/shared'
import { agentAttentionReason, agentOperationalState, agentPurpose, type AgentOperationalState } from '@/services/agent-presentation.service'
import AgentConnectionStatus from '@/components/AgentConnectionStatus.vue'
import { agentConnectionDiagnostic } from '@/services/agent-presentation.service'
import AgentHelp from '@/components/AgentHelp.vue'
import AgentOperationsPanel from '@/components/AgentOperationsPanel.vue'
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
const message = useMessage()
const dialog = useDialog()
const authStore = useAuthStore()

// ── State ─────────────────────────────────────────────────────────────────────

const agents   = ref<AgentInfo[]>([])
const downloads = ref<AgentDownloadInfo[]>([])
const loading  = ref(false)
const { failed: refreshUnavailable, loadedAt, succeed, fail } = useLoadState(() => reload())
const agentsLicensed = ref(true)
const newName  = ref('')
const creating = ref(false)
const showForm = ref(false)

const newToken    = ref('')
const showToken   = ref(false)
const newAgentId  = ref<number | null>(null)
const agentOnline = ref(false)
let   pollTimer: ReturnType<typeof setInterval> | null = null
let   listRefreshTimer: ReturnType<typeof setInterval> | null = null
const newAgentMode = ref<AgentMode>('USER_BOUND')
const newAgentType = ref<AgentType>('PROXY_AGENT')
const privateAccessSiteName = ref('')
const privateAccessEnvironment = ref('')
const privateAccessCidrs = ref('')
const privateAccessPorts = ref('22')
const onboardingPlatform = ref<'windows' | 'linux' | 'macos'>('windows')
const onboardingInstallMode = ref<'run' | 'service'>('service')

const showAlternativeWindowsDownload = ref(false)
const validatingAgent = ref(false)
const agentStatusFilter = ref<'all' | AgentOperationalState>('all')
const agentSearch = ref('')
const expandedAgentId = ref<number | null>(null)
const hosts = ref<HostPublic[]>([])
const testAgent = ref<AgentInfo | null>(null)
const testHostId = ref<number | null>(null)
const testLoading = ref(false)
const testResult = ref<TestConnectionResult | null>(null)

const serverUrl = computed(() => window.location.origin)
const windowsInstaller = computed(() => downloadInfo('windows_msi'))
const useWindowsInstaller = computed(() => onboardingPlatform.value === 'windows' && windowsInstaller.value.available && !showAlternativeWindowsDownload.value)
const agentStateCounts = computed(() => ({
  online: agents.value.filter(agent => agentOperationalState(agent) === 'online').length,
  attention: agents.value.filter(agent => agentOperationalState(agent) === 'attention').length,
  offline: agents.value.filter(agent => agentOperationalState(agent) === 'offline').length,
  revoked: agents.value.filter(agent => agentOperationalState(agent) === 'revoked').length,
}))
const filteredAgents = computed(() => {
  const query = agentSearch.value.trim().toLocaleLowerCase()
  return agents.value.filter(agent => {
    if (agentStatusFilter.value !== 'all' && agentOperationalState(agent) !== agentStatusFilter.value) return false
    if (!query) return true
    return [agent.name, agent.hostname, agent.lastHostname, agent.owner?.name, agent.owner?.email, agent.siteName, agent.environment, agentPurpose(agent, t).label]
      .filter(Boolean).some(value => String(value).toLocaleLowerCase().includes(query))
  })
})

const STATE_TONE = { online: 'success', attention: 'warning', offline: 'neutral', revoked: 'danger' } as const
const statusFilterOptions = computed(() => [
  { value: 'all' as const, label: `${t('common.all')} (${agents.value.length})` },
  ...(['online', 'attention', 'offline', 'revoked'] as const)
    .filter(state => agentStateCounts.value[state] > 0 || agentStatusFilter.value === state)
    .map(state => ({ value: state, label: `${t(`agents.stateFilter.${state}`)} (${agentStateCounts.value[state]})` })),
])
function clearFilters(): void {
  agentSearch.value = ''
  agentStatusFilter.value = 'all'
}

/** Short facts beside the agent type. Everything else lives in the details. */
function agentNotes(agent: AgentInfo): string[] {
  return [
    ...(agent.isDefault ? [t('agents.defaultBadge')] : []),
    ...(agent.maintenanceMode ? [t('agents.paused')] : []),
    ...(agent.poolName ? [`Pool ${agent.poolName} · P${agent.priority ?? 100}`] : []),
    ...(hasWideOpenPrivateAccess(agent) ? [t('agents.privateAccessWideOpenBadge')] : []),
    ...(agent.online ? [] : [t('agents.lastSeenAt', { date: formatDate(agent.lastSeenAt) })]),
  ]
}
function agentActions(agent: AgentInfo): RowAction[] {
  return [
    ...(agent.agentMode === 'SERVICE_BOUND' && !agent.isDefault && agent.active ? [{ key: 'default', label: t('agents.setDefault') }] : []),
    agent.revokedAt
      ? { key: 'reactivate', label: t('agents.reactivate') }
      : { key: 'revoke', label: t('agents.revoke'), danger: true },
    { key: 'delete', label: t('agents.delete'), danger: true },
  ]
}
function runAgentAction(key: string, agent: AgentInfo): void {
  if (key === 'default') void setDefault(agent)
  else if (key === 'reactivate') void reactivate(agent)
  else if (key === 'revoke') void revoke(agent)
  else if (key === 'delete') permanentDelete(agent)
}

function beginAgentSetup(): void {
  showForm.value = true
}
const hostOptions = computed(() =>
  hosts.value.map((host) => ({ label: `${host.name} (${host.ip}:${host.port})`, value: host.id })),
)
const newPrivateAccessIsWideOpen = computed(() =>
  splitList(privateAccessCidrs.value)?.some(isWideOpenCidr) ?? false,
)

// ── Data ──────────────────────────────────────────────────────────────────────

async function load(): Promise<void> {
  loading.value = true
  try {
    const features = await featuresService.get()
    agentsLicensed.value = features.agentsLicensed
    if (!agentsLicensed.value) {
      agents.value = []
      downloads.value = []
      succeed()
      return
    }
    // The installers are auxiliary: without them the agents still have to be shown.
    const [{ data: listedAgents }, { data: availableDownloads }] = await Promise.all([
      agentService.list(),
      agentService.downloads().catch(() => ({ data: downloads.value })),
    ])
    agents.value = listedAgents
    downloads.value = availableDownloads
    succeed()
    await loadHostsForTesting()
  } catch {
    fail()
  } finally {
    loading.value = false
  }
}

async function loadHostsForTesting(): Promise<void> {
  try {
    const { data } = await hostService.list({ page: 1, limit: 200 })
    hosts.value = data.data
  } catch {
    hosts.value = []
  }
}

/** After an interruption, compare with what was on screen: agents that dropped meanwhile still have to be announced. */
function reload(): Promise<void> { return loadedAt.value ? refreshAgents() : load() }

let refreshingAgents = false
async function refreshAgents(): Promise<void> {
  if (!agentsLicensed.value || refreshingAgents) return
  refreshingAgents = true
  try {
    const { data } = await agentService.list({ fresh: true })
    succeed()
    const previous = new Map(agents.value.map(agent => [agent.id, agent.online]))
    const dropped = data.filter(agent => previous.get(agent.id) === true && !agent.online)
    const recovered = data.filter(agent => previous.get(agent.id) === false && agent.online)
    if (dropped.length) message.warning(dropped.length === 1 ? `${dropped[0].name}: ${agentConnectionDiagnostic(dropped[0], t)?.message}` : t('agents.dropped', { count: dropped.length }), { duration: 8000 })
    if (recovered.length) message.success(t('agents.recovered', { count: recovered.length }, recovered.length), { duration: 8000 })
    agents.value = data
    if (newAgentId.value !== null) {
      agentOnline.value = data.some((agent) => agent.id === newAgentId.value && agent.online)
      if (agentOnline.value) stopConnectionPoll()
    }
  } catch {
    fail()
    // A failed list request is not evidence that agents disconnected.
  } finally { refreshingAgents = false }
}

function startListRefresh(): void {
  stopListRefresh()
  listRefreshTimer = setInterval(() => { void refreshAgents() }, 5000)
}

function stopListRefresh(): void {
  if (listRefreshTimer !== null) {
    clearInterval(listRefreshTimer)
    listRefreshTimer = null
  }
}

onMounted(() => {
  void load()
  startListRefresh()
})

// ── Create ────────────────────────────────────────────────────────────────────

async function create(): Promise<void> {
  if (!agentsLicensed.value) return
  if (!newName.value.trim()) return
  creating.value = true
  try {
    const agentMode = newAgentType.value === 'PRIVATE_ACCESS_CONNECTOR' ? 'SERVICE_BOUND' : newAgentMode.value
    const { data } = await agentService.create({
      name: newName.value.trim(),
      agentType: newAgentType.value,
      agentMode,
      ...(newAgentType.value === 'PRIVATE_ACCESS_CONNECTOR' && {
        privateAccess: {
          siteName: privateAccessSiteName.value.trim() || undefined,
          environment: privateAccessEnvironment.value.trim() || undefined,
          allowedCidrs: splitList(privateAccessCidrs.value),
          allowedPorts: splitPorts(privateAccessPorts.value),
        },
      }),
    })
    newToken.value  = data.token
    newAgentId.value = data.agent.id
    agentOnline.value = false
    showToken.value = true
    showAlternativeWindowsDownload.value = false
    showForm.value  = false
    newName.value    = ''
    newAgentMode.value = 'USER_BOUND'
    newAgentType.value = 'PROXY_AGENT'
    privateAccessSiteName.value = ''
    privateAccessEnvironment.value = ''
    privateAccessCidrs.value = ''
    privateAccessPorts.value = '22'
    await load()
    startConnectionPoll()
  } catch {
    message.error(t('agents.createError'))
  } finally {
    creating.value = false
  }
}

function setNewAgentType(agentType: AgentType): void {
  newAgentType.value = agentType
  if (agentType === 'PRIVATE_ACCESS_CONNECTOR') {
    newAgentMode.value = 'SERVICE_BOUND'
    onboardingInstallMode.value = 'service'
  }
}

function splitList(value: string): string[] | undefined {
  const items = value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean)
  return items.length > 0 ? items : undefined
}

function splitPorts(value: string): number[] | undefined {
  const items = value
    .split(/[,\n]/)
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isInteger(item) && item > 0 && item <= 65535)
  return items.length > 0 ? Array.from(new Set(items)) : undefined
}

function startConnectionPoll(): void {
  stopConnectionPoll()
  pollTimer = setInterval(() => {
    void refreshAgents()
  }, 2000)
}

function stopConnectionPoll(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

async function validateNewAgentConnection(): Promise<void> {
  if (newAgentId.value === null) return
  validatingAgent.value = true
  try {
    const { data } = await agentService.list({ fresh: true })
    agents.value = data
    agentOnline.value = data.some((agent) => agent.id === newAgentId.value && agent.online)
    if (agentOnline.value) {
      stopConnectionPoll()
      message.success(t('agents.onboarding.validationOnline'))
    } else {
      message.warning(t('agents.onboarding.validationWaiting'))
    }
  } catch {
    message.error(t('agents.onboarding.validationError'))
  } finally {
    validatingAgent.value = false
  }
}

function closeTokenModal(): void {
  showToken.value  = false
  newToken.value   = ''
  newAgentId.value = null
  agentOnline.value = false
  stopConnectionPoll()
}

onBeforeUnmount(() => {
  stopConnectionPoll()
  stopListRefresh()
})

// ── Revoke ────────────────────────────────────────────────────────────────────

async function revoke(agent: AgentInfo): Promise<void> {
  if (!agentsLicensed.value) return
  try {
    const { data: impact } = await agentService.impact(agent.id)
    const usage = `${t('agents.impactHosts', { count: impact.hostCount }, impact.hostCount)} ${t('agents.impactSessions', { count: impact.activeSessionCount }, impact.activeSessionCount)}`
    confirmAgentAction(t('agents.revoke'), `${usage} ${t('agents.revokeConfirm', { name: agent.name })}`, () => runAndReload(() => agentService.revoke(agent.id), 'agents.revoked', 'agents.revokeError'))
  } catch (error) {
    message.error(t(actionErrorKey(error) ?? 'agents.revokeError'))
  }
}

function permanentDelete(agent: AgentInfo): void {
  if (!agentsLicensed.value) return
  confirmAgentAction(t('agents.delete'), t('agents.deleteConfirm', { name: agent.name }), () => runAndReload(() => agentService.permanentDelete(agent.id), 'agents.deleted', 'agents.deleteError'))
}

function confirmAgentAction(action: string, content: string, onPositiveClick: () => Promise<void>): void {
  dialog.warning({ title: action, content, positiveText: action, negativeText: t('common.cancel'), onPositiveClick })
}

async function runAndReload(request: () => Promise<unknown>, done: string, failed: string): Promise<void> {
  try {
    await request()
    await load()
    message.success(t(done))
  } catch (error) {
    message.error(t(actionErrorKey(error) ?? failed))
    await load()
  }
}

async function setDefault(agent: AgentInfo): Promise<void> {
  if (!agentsLicensed.value) return
  await runAndReload(() => agentService.setDefault(agent.id), 'agents.setDefaultSuccess', 'agents.setDefaultError')
}

async function reactivate(agent: AgentInfo): Promise<void> {
  if (!agentsLicensed.value) return
  await runAndReload(() => agentService.reactivate(agent.id), 'agents.reactivated', 'agents.reactivateError')
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function copy(text: string, successKey: string): Promise<void> {
  try { await navigator.clipboard.writeText(text); message.success(t(successKey)) }
  catch { message.error(t('agents.onboarding.copyFailed')) }
}

function installScriptUrl(platform: 'linux' | 'macos' | 'windows'): string {
  const publicServer = encodeURIComponent(serverUrl.value)
  return `${serverUrl.value}/api/v1/agents/install/${platform}?server=${publicServer}`
}

function installCmd(platform: 'linux' | 'macos', token = '<TOKEN>', service = false): string {
  const args = `--token ${token}${service ? ' --service' : ''}`
  return `bash <(curl -fsSL ${installScriptUrl(platform)}) ${args}`
}

function installCmdWindows(token = '<TOKEN>', service = false): string {
  const args = `-Token ${token}${service ? ' -Service' : ''}`
  return `& ([scriptblock]::Create((irm ${installScriptUrl('windows')}))) ${args}`
}

function onboardingCommand(token = '<TOKEN>'): string {
  if (!downloadInfo(onboardingPlatform.value).available) return t('agents.download.unavailableCommand')
  if (onboardingInstallMode.value === 'service') {
    if (onboardingPlatform.value === 'windows') return installCmdWindows(token, true)
    return installCmd(onboardingPlatform.value, token, true)
  }
  if (onboardingPlatform.value === 'windows') return installCmdWindows(token)
  return installCmd(onboardingPlatform.value, token)
}

function onboardingPlatformNoteKey(): "agents.download.unavailableHint" | "agents.onboarding.windowsNote" | "agents.onboarding.macosNote" | "agents.onboarding.linuxNote" {
  if (!downloadInfo(onboardingPlatform.value).available) return 'agents.download.unavailableHint'
  if (onboardingPlatform.value === 'windows') return 'agents.onboarding.windowsNote'
  if (onboardingPlatform.value === 'macos') return 'agents.onboarding.macosNote'
  return 'agents.onboarding.linuxNote'
}

function canCopyOnboardingCommand(): boolean {
  return downloadInfo(onboardingPlatform.value).available
}

function downloadInfo(platform: AgentDownloadInfo['platform']): AgentDownloadInfo {
  return downloads.value.find((item) => item.platform === platform) ?? {
    platform,
    fileName: platform === 'windows_msi' ? 'NodeAccessAgent.msi' : platform === 'windows' ? 'nodeaccess-agent.exe' : `nodeaccess-agent-${platform}`,
    available: false,
    downloadUrl: `/api/v1/agents/download/${platform}`,
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return d(new Date(iso), 'short')
}

function formatPrivateAccessList(values: Array<string | number> | undefined): string {
  return values && values.length > 0 ? values.join(', ') : t('agents.privateAccessScopeAny')
}

function isWideOpenCidr(value: string): boolean {
  return value.trim() === '0.0.0.0/0'
}

function hasWideOpenPrivateAccess(agent: AgentInfo): boolean {
  return agent.privateAccess?.allowedCidrs?.some(isWideOpenCidr) ?? false
}

function formatAgentPlatform(agent: AgentInfo): string | null {
  const parts = [agent.platform, agent.arch].filter(Boolean)
  return parts.length ? parts.join(' / ') : null
}

function formatLastAgentPlatform(agent: AgentInfo): string | null {
  const parts = [agent.lastPlatform, agent.lastArch].filter(Boolean)
  return parts.length ? parts.join(' / ') : null
}

function openAgentHostTest(agent: AgentInfo): void {
  testAgent.value = agent
  testHostId.value = null
  testResult.value = null
  if (hosts.value.length === 0) void loadHostsForTesting()
}

async function runAgentHostTest(): Promise<void> {
  const agent = testAgent.value
  const host = hosts.value.find((item) => item.id === testHostId.value)
  if (!agent || !host) return

  testLoading.value = true
  testResult.value = null
  try {
    const { data } = await hostService.testConnection({
      hostId: host.id,
      agentId: agent.id,
      ip: host.ip,
      port: host.port,
      accessProtocol: host.accessProtocol ?? 'ssh',
      sshUser: host.sshUser,
      authType: host.authType,
      connectionMode: host.connectionMode === 'direct' ? 'agent_tenant_fallback' : host.connectionMode,
      pemKeyId: host.pemKeyId ?? undefined,
      bastionId: host.bastionId ?? undefined,
      groupId: host.groupId ?? undefined,
    })
    testResult.value = data
  } catch {
    testResult.value = { success: false, latencyMs: null, message: t('agents.test.error') }
  } finally {
    testLoading.value = false
  }
}
</script>

<template>
  <div class="p-4 sm:p-6">
    <div class="max-w-7xl">
      <PageHeader
        :title="$t('agents.title')"
        :description="$t('agents.subtitle')"
      >
        <template #help>
          <HelpButton :title="$t('agents.help.title')">
            <AgentHelp />
          </HelpButton>
        </template>
        <template
          v-if="agentsLicensed"
          #actions
        >
          <NButton
            type="primary"
            data-testid="agent-install-cta"
            @click="beginAgentSetup"
          >
            {{ $t('agents.install') }}
          </NButton>
        </template>
      </PageHeader>

      <NAlert
        v-if="!agentsLicensed"
        type="warning"
        :title="$t('agents.license.title')"
      >
        {{ $t('agents.license.description') }}
      </NAlert>
      <LoadProblem
        v-if="refreshUnavailable"
        data-testid="agent-status-stale"
        :loaded-at="loadedAt"
        :loading="loading"
        @retry="reload"
      />

      <template v-if="agentsLicensed">
        <div
          v-if="agents.length > 0"
          class="agent-tools"
        >
          <SegmentedControl
            v-model="agentStatusFilter"
            data-testid="agent-status-summary"
            :options="statusFilterOptions"
            :label="$t('agents.filterLabel')"
          />
          <NInput
            v-model:value="agentSearch"
            clearable
            :placeholder="$t('agents.searchPlaceholder')"
            :aria-label="$t('agents.search')"
            :input-props="{ 'aria-label': $t('agents.search') }"
            class="agent-tools__search"
          />
        </div>

        <!-- Create form -->
        <NModal
          v-model:show="showForm"
          preset="card"
          style="width:min(680px, calc(100vw - 32px))"
          :title="$t('agents.formTitle')"
          :mask-closable="!creating"
          data-agent-create-form
        >
          <div class="space-y-4">
            <section aria-labelledby="agent-type-label">
              <p
                id="agent-type-label"
                class="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--na-text-muted)]"
              >
                {{ $t('agents.formSections.type') }}
              </p>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                <button
                  class="agent-choice"
                  :aria-pressed="newAgentType === 'PROXY_AGENT'"
                  @click="setNewAgentType('PROXY_AGENT')"
                >
                  {{ $t('agents.typeProxy') }}
                  <p class="font-normal text-[var(--na-text-muted)] mt-0.5">
                    {{ $t('agents.typeProxyHint') }}
                  </p>
                </button>
                <button
                  class="agent-choice"
                  :aria-pressed="newAgentType === 'PRIVATE_ACCESS_CONNECTOR'"
                  @click="setNewAgentType('PRIVATE_ACCESS_CONNECTOR')"
                >
                  {{ $t('agents.typePrivateAccess') }}
                  <p class="font-normal text-[var(--na-text-muted)] mt-0.5">
                    {{ $t('agents.typePrivateAccessHint') }}
                  </p>
                </button>
              </div>
            </section>
            <!-- Mode selector -->
            <section
              v-if="newAgentType === 'PROXY_AGENT'"
              aria-labelledby="agent-mode-label"
            >
              <p
                id="agent-mode-label"
                class="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--na-text-muted)]"
              >
                {{ $t('agents.formSections.mode') }}
              </p>
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  class="agent-choice"
                  :aria-pressed="newAgentMode === 'USER_BOUND'"
                  @click="newAgentMode = 'USER_BOUND'"
                >
                  {{ $t('agents.modeUser') }}
                  <p class="font-normal text-[var(--na-text-muted)] mt-0.5">
                    {{ $t('agents.modeUserHint') }}
                  </p>
                </button>
                <button
                  class="agent-choice"
                  :aria-pressed="newAgentMode === 'SERVICE_BOUND'"
                  @click="newAgentMode = 'SERVICE_BOUND'"
                >
                  {{ $t('agents.modeService') }}
                  <p class="font-normal text-[var(--na-text-muted)] mt-0.5">
                    {{ $t('agents.modeServiceHint') }}
                  </p>
                </button>
              </div>
            </section>
            <NAlert
              v-if="newAgentType === 'PRIVATE_ACCESS_CONNECTOR'"
              type="info"
              :show-icon="false"
              class="text-xs"
            >
              {{ $t('agents.privateAccessNotice') }}
            </NAlert>
            <div
              v-if="newAgentType === 'PRIVATE_ACCESS_CONNECTOR'"
              class="grid grid-cols-1 md:grid-cols-2 gap-2"
            >
              <NInput
                v-model:value="privateAccessSiteName"
                :placeholder="$t('agents.privateAccessSitePlaceholder')"
              />
              <NInput
                v-model:value="privateAccessEnvironment"
                :placeholder="$t('agents.privateAccessEnvironmentPlaceholder')"
              />
              <NInput
                v-model:value="privateAccessCidrs"
                :placeholder="$t('agents.privateAccessCidrsPlaceholder')"
              />
              <NInput
                v-model:value="privateAccessPorts"
                :placeholder="$t('agents.privateAccessPortsPlaceholder')"
              />
            </div>
            <NAlert
              v-if="newAgentType === 'PRIVATE_ACCESS_CONNECTOR' && newPrivateAccessIsWideOpen"
              type="warning"
              :show-icon="false"
              class="text-xs"
            >
              {{ $t('agents.privateAccessWideOpenWarning') }}
            </NAlert>
            <div>
              <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--na-text-muted)]">
                {{ $t('agents.formSections.identity') }}
              </p>
              <NInput
                v-model:value="newName"
                :placeholder="$t('agents.namePlaceholder')"
                @keydown.enter="create"
              />
            </div>
            <div class="flex justify-end gap-2">
              <NButton
                :disabled="creating"
                @click="showForm = false"
              >
                {{ $t('common.cancel') }}
              </NButton>
              <NButton
                type="primary"
                :loading="creating"
                :disabled="!newName.trim()"
                @click="create"
              >
                {{ $t('agents.create') }}
              </NButton>
            </div>
          </div>
        </NModal>

        <!-- Agent list -->
        <div>
          <NSpin
            v-if="loading && agents.length === 0"
            class="py-8 flex justify-center"
          />
          <EmptyState
            v-else-if="agents.length === 0 && !refreshUnavailable"
            :title="$t('agents.empty')"
            :description="$t('agents.emptyHint')"
          >
            <NButton @click="beginAgentSetup">
              {{ $t('agents.install') }}
            </NButton>
          </EmptyState>
          <EmptyState
            v-else-if="filteredAgents.length === 0 && agents.length > 0"
            :title="$t('agents.emptyFiltered')"
          >
            <NButton @click="clearFilters">
              {{ $t('agents.showAll') }}
            </NButton>
          </EmptyState>
          <article
            v-for="agent in filteredAgents"
            :key="agent.id"
            class="agent-row"
            data-agent-row
          >
            <div class="agent-row__main">
              <StatusLabel
                class="agent-row__state"
                :tone="STATE_TONE[agentOperationalState(agent)]"
              >
                {{ $t(`agents.state.${agentOperationalState(agent)}`) }}
              </StatusLabel>
              <div class="agent-row__text">
                <h2>{{ agent.name }}</h2>
                <p>
                  <span :title="agentPurpose(agent, t).description">{{ agentPurpose(agent, t).label }}</span>
                  <span
                    v-for="note in agentNotes(agent)"
                    :key="note"
                  >{{ note }}</span>
                </p>
                <p
                  v-if="agentAttentionReason(agent, t)"
                  class="agent-row__reason"
                >
                  {{ agentAttentionReason(agent, t) }}
                </p>
              </div>
              <div class="agent-row__actions">
                <NButton
                  v-if="agent.online"
                  size="small"
                  :title="$t('agents.test.hint')"
                  @click="openAgentHostTest(agent)"
                >
                  {{ $t('agents.test.action') }}
                </NButton>
                <NButton
                  size="small"
                  quaternary
                  :aria-expanded="expandedAgentId === agent.id"
                  @click="expandedAgentId = expandedAgentId === agent.id ? null : agent.id"
                >
                  {{ expandedAgentId === agent.id ? $t('agents.hideDetails') : $t('agents.showDetails') }}
                </NButton>
                <RowMenu
                  :name="agent.name"
                  :actions="agentActions(agent)"
                  @select="(key: string) => runAgentAction(key, agent)"
                />
              </div>
            </div>

            <div
              v-if="expandedAgentId === agent.id"
              class="agent-details"
              data-agent-diagnostics
            >
              <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div class="text-[11px] font-semibold text-[var(--na-text-muted)]">
                  {{ $t('agents.diagnostics.title') }}
                </div>
                <span class="text-[11px] text-[var(--na-text-muted)]">{{ agent.online ? $t('agents.diagnostics.current') : $t('agents.diagnostics.lastKnown') }}</span>
              </div>

              <AgentConnectionStatus :agent="agent" />
              <dl
                v-if="agent.agentType === 'PRIVATE_ACCESS_CONNECTOR' || agent.owner"
                class="agent-scope"
              >
                <template v-if="authStore.isAdmin && agent.owner">
                  <dt>{{ $t('agents.owner') }}</dt>
                  <dd>{{ agent.owner.name }} ({{ agent.owner.email }})</dd>
                </template>
                <template v-if="agent.agentType === 'PRIVATE_ACCESS_CONNECTOR'">
                  <dt>{{ $t('agents.privateAccessScope') }}</dt>
                  <dd>{{ [agent.siteName || $t('agents.privateAccessScopeUnset'), agent.environment].filter(Boolean).join(' / ') }}</dd>
                  <dt>{{ $t('agents.privateAccessCidrs') }}</dt>
                  <dd class="font-mono">
                    {{ formatPrivateAccessList(agent.privateAccess?.allowedCidrs) }}
                  </dd>
                  <dt>{{ $t('agents.privateAccessPorts') }}</dt>
                  <dd class="font-mono">
                    {{ formatPrivateAccessList(agent.privateAccess?.allowedPorts) }}
                  </dd>
                </template>
              </dl>
              <div class="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                <div
                  v-if="agent.hostname || agent.lastHostname"
                  class="agent-fact"
                >
                  <div class="text-[11px] text-[var(--na-text-muted)]">
                    {{ $t('agents.hostname') }}
                  </div>
                  <div class="mt-1 truncate font-mono text-[11px] text-[var(--na-text)]">
                    {{ agent.hostname ?? agent.lastHostname }}
                  </div>
                </div>

                <div
                  v-if="formatAgentPlatform(agent) || formatLastAgentPlatform(agent)"
                  class="agent-fact"
                >
                  <div class="text-[11px] text-[var(--na-text-muted)]">
                    {{ $t('agents.platform') }}
                  </div>
                  <div class="mt-1 truncate font-mono text-[11px] text-[var(--na-text)]">
                    {{ formatAgentPlatform(agent) ?? formatLastAgentPlatform(agent) }}
                  </div>
                </div>

                <div
                  v-if="agent.version || agent.lastVersion"
                  class="agent-fact"
                >
                  <div class="text-[11px] text-[var(--na-text-muted)]">
                    {{ $t('agents.version') }}
                  </div>
                  <div class="mt-1 truncate font-mono text-[11px] text-[var(--na-text)]">
                    v{{ agent.version ?? agent.lastVersion }}
                  </div>
                </div>

                <div
                  v-if="agent.remoteIp || agent.lastRemoteIp"
                  class="agent-fact"
                >
                  <div class="text-[11px] text-[var(--na-text-muted)]">
                    {{ $t('agents.remoteIp') }}
                  </div>
                  <div class="mt-1 truncate font-mono text-[11px] text-[var(--na-text)]">
                    {{ agent.remoteIp ?? agent.lastRemoteIp }}
                  </div>
                </div>

                <div
                  v-if="agent.lastSeenAt"
                  class="agent-fact"
                >
                  <div class="text-[11px] text-[var(--na-text-muted)]">
                    {{ $t('agents.heartbeat') }}
                  </div>
                  <div class="mt-1 text-[11px] text-[var(--na-text)]">
                    {{ formatDate(agent.lastSeenAt) }}
                  </div>
                </div>

                <div
                  v-if="agent.connectedAt || agent.lastConnectedAt"
                  class="agent-fact"
                >
                  <div class="text-[11px] text-[var(--na-text-muted)]">
                    {{ $t('agents.lastConnected') }}
                  </div>
                  <div class="mt-1 text-[11px] text-[var(--na-text)]">
                    {{ formatDate(agent.connectedAt ?? agent.lastConnectedAt) }}
                  </div>
                </div>

                <div
                  v-if="agent.lastDisconnectedAt"
                  class="agent-fact"
                >
                  <div class="text-[11px] text-[var(--na-text-muted)]">
                    {{ $t('agents.lastDisconnected') }}
                  </div>
                  <div class="mt-1 text-[11px] text-[var(--na-text)]">
                    {{ formatDate(agent.lastDisconnectedAt) }}
                  </div>
                </div>
              </div>
              <AgentOperationsPanel
                :agent="agent"
                @refreshed="load"
              />
            </div>
          </article>
        </div>
      </template>
    </div>

    <!-- ── Token modal (shown once after creation) ───────────────────────── -->
    <NModal
      v-if="agentsLicensed"
      v-model:show="showToken"
      :mask-closable="false"
      preset="card"
      style="max-width:560px;"
      :title="$t('agents.tokenTitle')"
      :data-download-platforms="downloads.map(item => `${item.platform}:${item.available}`).join(',')"
    >
      <div class="space-y-4">
        <div class="agent-callout agent-callout--warning">
          {{ $t('agents.tokenWarning') }}
        </div>

        <div class="grid grid-cols-4 gap-2 text-xs">
          <div
            v-for="(step, index) in [
              $t('agents.onboarding.stepCreate'),
              $t('agents.onboarding.stepPlatform'),
              $t('agents.onboarding.stepRun'),
              $t('agents.onboarding.stepValidate'),
            ]"
            :key="`agent-onboarding-step-${index}`"
            class="rounded border px-2.5 py-2"
            :class="index === 0 || (index === 1 && newToken) || (index === 2 && newToken) || (index === 3 && agentOnline)
              ? 'agent-callout'
              : 'na-panel border text-[var(--na-text-muted)]'"
          >
            <div class="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--na-text-muted)]">
              {{ $t('agents.onboarding.stepLabel', { number: index + 1 }) }}
            </div>
            {{ step }}
          </div>
        </div>

        <div data-testid="agent-enrollment-token">
          <p class="text-xs text-[var(--na-text-muted)] mb-1">
            {{ $t('agents.tokenLabel') }}
          </p>
          <div class="flex items-start gap-2">
            <code class="na-code min-w-0 flex-1 rounded p-2 text-xs break-all select-all">{{ newToken }}</code>
            <NButton
              size="small"
              data-testid="agent-copy-token"
              :disabled="!newToken"
              @click="copy(newToken, 'agents.tokenCopied')"
            >
              {{ $t('agents.copy') }}
            </NButton>
          </div>
          <p class="mt-2 text-xs text-[var(--na-text-muted)]">
            {{ $t('agents.onboarding.tokenUsage') }}
          </p>
        </div>

        <div class="na-panel rounded-lg border p-3">
          <p class="text-xs font-semibold text-[var(--na-text)] mb-2">
            {{ $t('agents.onboarding.platformTitle') }}
          </p>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="platform in (['windows', 'linux', 'macos'] as const)"
              :key="`agent-onboarding-platform-${platform}`"
              class="agent-choice"
              :aria-pressed="onboardingPlatform === platform"
              @click="onboardingPlatform = platform"
            >
              <span>{{ platform === 'windows' ? 'Windows' : platform === 'linux' ? 'Linux' : 'macOS' }}</span>
              <NTag
                v-if="!downloadInfo(platform).available"
                size="tiny"
                class="ml-1"
              >
                {{ $t('agents.download.notPublished') }}
              </NTag>
            </button>
          </div>
          <p class="mt-2 text-[11px] text-[var(--na-text-muted)]">
            {{ useWindowsInstaller ? $t('agents.onboarding.installerNote') : $t(onboardingPlatformNoteKey()) }}
          </p>
        </div>

        <div
          v-if="!useWindowsInstaller"
          class="na-panel rounded-lg border p-3"
          data-testid="agent-command-mode"
        >
          <p class="text-xs font-semibold text-[var(--na-text)] mb-2">
            {{ $t('agents.onboarding.installModeTitle') }}
          </p>
          <div class="grid grid-cols-2 gap-2">
            <button
              class="agent-choice"
              :aria-pressed="onboardingInstallMode === 'run'"
              @click="onboardingInstallMode = 'run'"
            >
              <div class="text-xs font-semibold">
                {{ $t('agents.onboarding.runNow') }}
              </div>
              <div class="mt-1 text-[11px] text-[var(--na-text-muted)]">
                {{ $t('agents.onboarding.runNowHint') }}
              </div>
            </button>
            <button
              class="agent-choice"
              :aria-pressed="onboardingInstallMode === 'service'"
              @click="onboardingInstallMode = 'service'"
            >
              <div class="text-xs font-semibold">
                {{ $t('agents.onboarding.installService') }}
              </div>
              <div class="mt-1 text-[11px] text-[var(--na-text-muted)]">
                {{ $t('agents.onboarding.installServiceHint') }}
              </div>
            </button>
          </div>
        </div>

        <div>
          <p
            v-if="!useWindowsInstaller"
            class="text-xs text-[var(--na-text-muted)] mb-1"
          >
            {{ $t('agents.commandLabel') }}
          </p>
          <div
            v-if="useWindowsInstaller"
            class="agent-callout mb-3"
            data-testid="windows-msi-option"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="text-sm font-semibold text-[var(--na-text-strong)]">
                    {{ $t('agents.onboarding.windowsInstallerTitle') }}
                  </p>
                  <NTag
                    size="tiny"
                    type="success"
                  >
                    {{ $t('agents.onboarding.recommended') }}
                  </NTag>
                </div>
                <p class="mt-1 text-xs text-[var(--na-text-muted)]">
                  {{ $t('agents.onboarding.windowsInstallerHint') }}
                </p>
                <p
                  v-if="windowsInstaller.version"
                  class="mt-1 text-[11px] text-[var(--na-text-muted)]"
                >
                  v{{ windowsInstaller.version }} · x64
                </p>
              </div>
              <NButton
                tag="a"
                type="primary"
                :href="windowsInstaller.downloadUrl"
                :download="windowsInstaller.fileName"
                data-testid="windows-msi-download"
              >
                {{ $t('agents.onboarding.downloadInstaller') }}
              </NButton>
            </div>
            <p class="mt-2 text-[11px] text-[var(--na-text-muted)]">
              {{ $t('agents.onboarding.windowsInstallerNext') }}
            </p>
          </div>
          <NButton
            v-if="onboardingPlatform === 'windows' && windowsInstaller.available && downloadInfo('windows').available"
            text
            size="small"
            class="mb-2"
            :aria-expanded="showAlternativeWindowsDownload"
            data-testid="windows-exe-toggle"
            @click="showAlternativeWindowsDownload = !showAlternativeWindowsDownload"
          >
            {{ showAlternativeWindowsDownload ? $t('agents.onboarding.useInstaller') : $t('agents.onboarding.otherWindowsOptions') }}
          </NButton>
          <div
            v-if="downloadInfo(onboardingPlatform).available && (onboardingPlatform !== 'windows' || !windowsInstaller.available || showAlternativeWindowsDownload)"
            class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--na-border)] px-3 py-2"
            data-testid="agent-binary-download"
          >
            <span class="text-xs text-[var(--na-text-muted)]">{{ downloadInfo(onboardingPlatform).fileName }}</span>
            <NButton
              tag="a"
              size="small"
              secondary
              :href="downloadInfo(onboardingPlatform).downloadUrl"
              :download="downloadInfo(onboardingPlatform).fileName"
            >
              {{ $t('common.download') }}
            </NButton>
          </div>
          <p
            v-if="onboardingPlatform === 'windows' && !useWindowsInstaller"
            class="mb-2 text-xs text-[var(--na-text-muted)]"
          >
            {{ $t('agents.onboarding.exeUsage') }}
          </p>
          <div
            v-if="!useWindowsInstaller"
            class="flex gap-2 items-start"
            data-testid="agent-enrollment-command"
          >
            <div
              class="na-code flex-1 font-mono text-xs rounded p-2 break-all select-all leading-relaxed text-[var(--na-text)]"
            >
              {{ onboardingCommand(newToken) }}
            </div>
            <NButton
              size="small"
              :disabled="!canCopyOnboardingCommand()"
              @click="copy(onboardingCommand(newToken), 'agents.commandCopied')"
            >
              {{ $t('agents.copy') }}
            </NButton>
          </div>
          <p
            v-if="!useWindowsInstaller"
            class="mt-2 text-[11px] text-[var(--na-text-muted)]"
          >
            {{ $t('agents.onboarding.commandHint') }}
          </p>
        </div>

        <!-- Connection status -->
        <div
          data-testid="agent-connection-status"
          class="flex items-center gap-3 rounded border p-3 text-sm transition-colors"
          :class="agentOnline
            ? 'agent-callout agent-callout--success'
            : 'na-panel border text-[var(--na-text-muted)]'"
        >
          <template v-if="agentOnline">
            <span class="w-2 h-2 rounded-full bg-[var(--na-success-text)] shrink-0" />
            {{ $t('agents.connectionReady') }}
          </template>
          <template v-else>
            <NSpin size="small" />
            {{ $t('agents.connectionWaiting') }}
          </template>
        </div>

        <div class="flex flex-wrap justify-end gap-2">
          <NButton
            :loading="validatingAgent"
            @click="validateNewAgentConnection"
          >
            {{ $t('agents.onboarding.validate') }}
          </NButton>
          <NButton
            type="primary"
            @click="closeTokenModal"
          >
            {{ $t('agents.tokenDone') }}
          </NButton>
        </div>
      </div>
    </NModal>

    <NModal
      :show="testAgent !== null"
      preset="card"
      style="max-width: 620px;"
      :title="$t('agents.test.title')"
      @update:show="(show) => { if (!show) testAgent = null }"
    >
      <div class="space-y-4">
        <NAlert
          v-if="testAgent"
          type="info"
          :show-icon="false"
        >
          {{ $t('agents.test.description', { agent: testAgent.name }) }}
        </NAlert>

        <div>
          <p class="mb-1 text-xs font-semibold text-[var(--na-text)]">
            {{ $t('agents.test.hostLabel') }}
          </p>
          <NSelect
            v-model:value="testHostId"
            :options="hostOptions"
            filterable
            :placeholder="$t('agents.test.hostPlaceholder')"
          />
        </div>

        <div
          v-if="testResult"
          class="rounded-lg border p-3 text-sm"
          :class="testResult.success
            ? 'agent-callout agent-callout--success'
            : 'border-red-900/50 bg-red-950/20'"
        >
          <div class="flex flex-wrap items-center gap-2">
            <NTag
              size="small"
              :type="testResult.success ? 'success' : 'error'"
            >
              {{ testResult.success ? $t('agents.test.success') : $t('agents.test.failed') }}
            </NTag>
            <span class="text-[var(--na-text)]">{{ testResult.message }}</span>
            <span
              v-if="testResult.latencyMs !== null"
              class="text-[11px] text-[var(--na-text-muted)]"
            >
              {{ testResult.latencyMs }}ms
            </span>
          </div>
        </div>

        <div class="flex justify-end gap-2">
          <NButton @click="testAgent = null">
            {{ $t('common.cancel') }}
          </NButton>
          <NButton
            type="primary"
            :loading="testLoading"
            :disabled="testHostId === null"
            @click="runAgentHostTest"
          >
            {{ $t('agents.test.run') }}
          </NButton>
        </div>
      </div>
    </NModal>
  </div>
</template>

<style scoped>
.agent-callout { padding: 10px 12px; border: 1px solid var(--na-border); border-radius: 8px; background: var(--na-highlight); color: var(--na-text); font-size: 13px; }
.agent-callout--warning { border-left: 3px solid var(--na-warning-text); }
.agent-callout--success { border-left: 3px solid var(--na-success-text); }
.agent-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 16px; }
.agent-tools__search { flex: 0 1 300px; }
.agent-row { margin-bottom: 8px; padding: 14px 16px; border: 1px solid var(--na-border); border-radius: 10px; background: var(--na-surface); }
.agent-row__main { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px 16px; }
.agent-row__state { flex: 0 0 104px; padding-top: 1px; font-size: 13px; }
.agent-row__text { flex: 1 1 240px; min-width: 0; color: var(--na-text-muted); font-size: 13px; }
.agent-row__text h2 { margin: 0; color: var(--na-text-strong); font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.agent-row__text p { margin: 2px 0 0; }
.agent-row__text p > span + span::before { content: ' · '; }
.agent-row__text .agent-row__reason { color: var(--na-text); }
.agent-row__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.agent-details { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--na-border); }
.agent-fact { min-width: 0; padding: 4px 0; }
.agent-scope { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 16px; margin: 12px 0; font-size: 12px; }
.agent-scope dt { color: var(--na-text-muted); }
.agent-scope dd { margin: 0; color: var(--na-text); overflow-wrap: anywhere; }
.agent-choice { padding: 10px 12px; border: 1px solid var(--na-border); border-radius: 8px; color: var(--na-text); font-size: 13px; font-weight: 500; text-align: left; }
.agent-choice:hover { border-color: var(--na-border-strong); }
.agent-choice[aria-pressed='true'] { border-color: var(--na-accent); background: var(--na-highlight); color: var(--na-text-strong); }
.agent-choice:focus-visible { outline: 2px solid var(--na-accent); outline-offset: 2px; }
</style>
