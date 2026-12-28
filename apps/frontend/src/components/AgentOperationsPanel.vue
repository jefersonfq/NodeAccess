<script setup lang="ts">
import { agentHistoryDiagnostic } from '@/services/agent-presentation.service'
import { computed, ref } from 'vue'
import { NAlert, NButton, NInput, NInputNumber, useDialog, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import { agentService, type AgentInfo } from '@/services/agent.service'

const props = defineProps<{ agent: AgentInfo }>()
const emit = defineEmits<{ refreshed: [] }>()
const message = useMessage()
const dialog = useDialog()
const { d, t } = useI18n()
const busy = ref(false)
const operationError = ref('')
const impact = ref<Awaited<ReturnType<typeof agentService.impact>>['data'] | null>(null)
const history = ref<Awaited<ReturnType<typeof agentService.history>>['data'] | null>(null)
const historyRows = computed(() => history.value?.events.map(event => ({ ...event, ...agentHistoryDiagnostic(event, t) })) ?? [])
const rotatedToken = ref('')
const poolName = ref(props.agent.poolName ?? '')
const priority = ref(props.agent.priority ?? 100)

const checks = computed(() => {
  const { online, tlsMode, heartbeatAgeMs, versionStatus, minimumSupportedVersion, version } = props.agent
  return [
    { key: 'channel', ok: online, detail: t(online ? 'agents.operations.channel.ok' : 'agents.operations.channel.off') },
    { key: 'tls', ok: tlsMode === 'verified', detail: t(`agents.operations.tls.${tlsMode === 'verified' || tlsMode === 'insecure' ? tlsMode : 'unknown'}`) },
    { key: 'heartbeat', ok: online && (heartbeatAgeMs ?? Infinity) < 60_000, detail: heartbeatAgeMs == null ? t('agents.operations.heartbeat.none') : t('agents.operations.heartbeat.age', { seconds: Math.round(heartbeatAgeMs / 1000) }) },
    { key: 'version', ok: versionStatus === 'current', detail: versionDetail(versionStatus === 'outdated', minimumSupportedVersion, version) },
  ].map(check => ({ ...check, label: t(`agents.operations.${check.key}.label`) }))
})
function versionDetail(outdated: boolean, minimum?: string | null, version?: string | null): string {
  if (outdated) return minimum ? t('agents.operations.version.update', { version: minimum }) : t('agents.operations.version.updateCurrent')
  return version ? t('agents.operations.version.current', { version }) : t('agents.operations.version.unknown')
}

async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
  if (busy.value) return
  busy.value = true
  operationError.value = ''
  try { return await action() }
  catch (error) {
    operationError.value = (error as { response?: { data?: { message?: string } } }).response?.data?.message || t('agents.operations.error')
    return undefined
  } finally { busy.value = false }
}
async function loadImpact(): Promise<void> { const result = await run(() => agentService.impact(props.agent.id)); impact.value = result?.data ?? null }
async function loadHistory(): Promise<void> { const result = await run(() => agentService.history(props.agent.id)); history.value = result?.data ?? null }
async function toggleMaintenance(): Promise<void> {
  const result = await run(() => agentService.setMaintenance(props.agent.id, !props.agent.maintenanceMode))
  if (!result) return
  message.success(t(props.agent.maintenanceMode ? 'agents.operations.resumed' : 'agents.operations.paused'))
  emit('refreshed')
}
function confirmRotate(): void {
  dialog.warning({ title: t('agents.operations.rotate'), content: t('agents.operations.rotateConfirm'), positiveText: t('agents.operations.rotate'), negativeText: t('common.cancel'), onPositiveClick: rotate })
}
async function rotate(): Promise<void> {
  const result = await run(() => agentService.rotateToken(props.agent.id))
  rotatedToken.value = result?.data.token ?? ''
}
async function savePool(): Promise<void> {
  const result = await run(() => agentService.configurePool(props.agent.id, { poolName: poolName.value || null, priority: priority.value ?? 100 }))
  if (!result) return
  message.success(t('agents.operations.poolSaved'))
  emit('refreshed')
}
async function copyToken(): Promise<void> {
  try { await navigator.clipboard.writeText(rotatedToken.value); message.success(t('agents.operations.tokenCopied')) }
  catch { message.error(t('agents.onboarding.copyFailed')) }
}
</script>

<template>
  <section
    class="mt-3 space-y-4 border-t border-[var(--na-border)] pt-3"
    data-agent-operations
  >
    <div>
      <h3 class="text-xs font-semibold text-[var(--na-text)]">
        {{ t('agents.operations.title') }}
      </h3>
      <div class="mt-2 grid gap-2 md:grid-cols-2">
        <div
          v-for="check in checks"
          :key="check.key"
          class="na-item rounded border p-2"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium">{{ check.label }}</span><StatusLabel
              class="text-xs"
              :tone="check.ok ? 'success' : 'warning'"
            >
              {{ check.ok ? 'OK' : t('agents.operations.check') }}
            </StatusLabel>
          </div>
          <p class="mt-1 text-[11px] text-[var(--na-text-muted)]">
            {{ check.detail }}
          </p>
        </div>
      </div>
    </div>

    <div class="flex flex-wrap gap-2">
      <NButton
        size="small"
        :loading="busy"
        @click="loadImpact"
      >
        {{ t('agents.operations.impact') }}
      </NButton>
      <NButton
        size="small"
        :loading="busy"
        @click="loadHistory"
      >
        {{ t('agents.operations.history') }}
      </NButton>
      <NButton
        size="small"
        :loading="busy"
        @click="toggleMaintenance"
      >
        {{ t(agent.maintenanceMode ? 'agents.operations.resume' : 'agents.operations.pause') }}
      </NButton>
      <NButton
        size="small"
        :loading="busy"
        @click="confirmRotate"
      >
        {{ t('agents.operations.rotate') }}
      </NButton>
    </div>

    <p class="text-xs text-[var(--na-text-muted)]">
      {{ t('agents.operations.pauseHint') }}
    </p>
    <NAlert
      v-if="operationError"
      type="error"
    >
      {{ operationError }}
    </NAlert>
    <NAlert
      v-if="impact"
      :type="impact.safeToRevoke ? 'success' : 'warning'"
      :show-icon="false"
    >
      {{ t('agents.impactHosts', { count: impact.hostCount }, impact.hostCount) }} {{ t('agents.impactSessions', { count: impact.activeSessionCount }, impact.activeSessionCount) }} {{ t(impact.safeToRevoke ? 'agents.operations.safe' : 'agents.operations.unsafe') }}
    </NAlert>
    <NAlert
      v-if="rotatedToken"
      type="warning"
      :title="t('agents.operations.newCredential')"
    >
      <div class="mt-2 flex gap-2">
        <code class="min-w-0 flex-1 break-all">{{ rotatedToken }}</code><NButton
          size="small"
          @click="copyToken"
        >
          {{ t('common.copy') }}
        </NButton>
      </div>
    </NAlert>

    <div
      v-if="agent.agentMode === 'SERVICE_BOUND'"
      class="grid gap-2 rounded border border-[var(--na-border)] p-3 sm:grid-cols-[1fr_150px_auto]"
    >
      <NInput
        v-model:value="poolName"
        :input-props="{ 'aria-label': t('agents.operations.pool') }"
        :placeholder="t('agents.operations.poolPlaceholder')"
      />
      <NInputNumber
        v-model:value="priority"
        :input-props="{ 'aria-label': t('agents.operations.priority') }"
        :show-button="false"
        :min="1"
        :max="1000"
      />
      <NButton
        size="small"
        :loading="busy"
        @click="savePool"
      >
        {{ t('agents.operations.savePool') }}
      </NButton>
      <p class="text-[11px] text-[var(--na-text-muted)] sm:col-span-3">
        {{ t('agents.operations.priorityHint') }}
      </p>
    </div>

    <div
      v-if="history"
      class="na-code rounded border p-3 text-xs"
    >
      <p class="font-medium">
        {{ t('agents.historyConnections', { count: history.reconnects }, history.reconnects) }}, {{ t('agents.historyDrops', { count: history.disconnects }, history.disconnects) }}
      </p>
      <ul
        class="mt-2 max-h-32 space-y-1 overflow-auto"
        :aria-label="t('agents.operations.historyLabel')"
      >
        <li
          v-for="(event, index) in historyRows"
          :key="`${event.action}-${event.createdAt}-${index}`"
          class="break-words border-b border-[var(--na-border)] py-2"
        >
          {{ d(new Date(event.createdAt), 'short') }} · {{ event.label }}
          <p
            v-if="event.reportedAt"
            class="mt-1"
          >
            {{ t('agents.operations.reported', { date: d(new Date(event.reportedAt), 'short') }) }}
          </p>
          <p
            v-if="event.reference"
            class="mt-1 break-all"
          >
            {{ t('agents.reference', { reference: event.reference }) }}
          </p>
        </li>
      </ul>
    </div>
  </section>
</template>
