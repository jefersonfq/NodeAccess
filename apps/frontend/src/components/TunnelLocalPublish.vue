<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { NAlert, NButton, NModal, NSelect, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { agentService, type AgentInfo } from '@/services/agent.service'
import { tunnelService, type TunnelInfo } from '@/services/tunnel.service'
import { useAuthStore } from '@/stores/auth'

const props = defineProps<{ tunnel: Pick<TunnelInfo, 'id' | 'requestedLocalPort' | 'localAgent'> }>()
const emit = defineEmits<{ updated: [TunnelInfo] }>()
const { t } = useI18n()
const message = useMessage()
const auth = useAuthStore()
const selectId = useId()
const visible = ref(false)
const busy = ref(false)
const loading = ref(false)
const error = ref('')
const agents = ref<AgentInfo[]>([])
const selected = ref<number | null>(null)
const port = ref(1024)
const endpoint = computed(() => '127.0.0.1:' + props.tunnel.localAgent?.port)
const suggestion = computed(() => port.value === 65535 ? 65534 : port.value + 1)

function compatible(agent: AgentInfo): boolean {
  const version = agent.version?.match(/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/)
  return !!version && (Number(version[1]) > 1 || (Number(version[1]) === 1 && Number(version[2]) >= 5))
}

const options = computed(() => agents.value.map(agent => ({
  label: [agent.name, agent.hostname, agent.version].filter(Boolean).join(' · '),
  value: agent.id,
  disabled: !compatible(agent),
})))
const canPublish = computed(() => !busy.value && !loading.value &&
  options.value.some(option => option.value === selected.value && !option.disabled) &&
  Number.isInteger(port.value) && port.value >= 1024 && port.value <= 65535)

watch([selected, port], () => { if (error.value !== 'loadError') error.value = '' })
watch(() => [props.tunnel.id, props.tunnel.localAgent?.id], ([id, agent], [previous]) => {
  if (id !== previous || agent) visible.value = false
})

async function refresh(): Promise<void> {
  if (busy.value || loading.value) return
  loading.value = true
  error.value = ''
  agents.value = []
  selected.value = null
  try {
    const { data } = await agentService.list({ fresh: true })
    agents.value = data.filter(agent => agent.agentMode === 'USER_BOUND' && agent.online && agent.active !== false && !agent.maintenanceMode && !agent.revokedAt &&
      (agent.owner ? agent.owner.id === auth.user?.id : !auth.isAdmin))
    const eligible = agents.value.filter(compatible)
    if (eligible.length === 1) selected.value = eligible[0].id
  } catch { error.value = 'loadError' }
  finally { loading.value = false }
}

function open(): void {
  const requested = props.tunnel.requestedLocalPort
  port.value = requested >= 1024 ? requested : 13306
  visible.value = true
  void refresh()
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(endpoint.value)
    message.success(t('localPublication.copied'))
  } catch { message.error(t('localPublication.copyError')) }
}

function failureKey(cause: unknown): string {
  const data = (cause as { response?: { data?: { code?: string; message?: string } } }).response?.data
  if (data?.code === 'AGENT_LISTEN_FAILED' && data.message?.includes('EADDRINUSE')) return 'conflict'
  if (data?.message?.includes('localPorts')) return 'policy'
  if (data?.code === 'AGENT_UPDATE_REQUIRED') return 'update'
  if (data?.code === 'AGENT_LISTENER_CLOSED') return 'offline'
  if (data?.code === 'AGENT_FORBIDDEN') return 'route'
  return 'failed'
}

async function publish(): Promise<void> {
  if (!canPublish.value || !selected.value) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await tunnelService.publishLocal(props.tunnel.id, selected.value, port.value)
    emit('updated', data)
    visible.value = false
    if (data.localAgent) message.success(t('localPublication.published', {
      name: data.localAgent.name, endpoint: '127.0.0.1:' + data.localAgent.port,
    }))
  } catch (cause) { error.value = failureKey(cause) }
  finally { busy.value = false }
}

async function unpublish(): Promise<void> {
  if (busy.value) return
  busy.value = true
  try {
    const { data } = await tunnelService.unpublishLocal(props.tunnel.id)
    emit('updated', data)
    message.success(t('localPublication.stopped'))
  } catch { message.error(t('localPublication.stopError')) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 min-w-0">
    <template v-if="tunnel.localAgent">
      <span class="break-all">{{ tunnel.localAgent.name }}</span>
      <NButton
        size="small"
        :title="t('localPublication.copy', { name: tunnel.localAgent.name })"
        @click="copy"
      >
        {{ endpoint }}
      </NButton>
      <NButton
        size="small"
        :loading="busy"
        @click="unpublish"
      >
        {{ t('localPublication.unpublish') }}
      </NButton>
    </template>
    <NButton
      v-else
      size="small"
      class="publish-button"
      :disabled="busy || loading"
      @click="open"
    >
      {{ t('localPublication.open') }}
    </NButton>
    <NModal
      :show="visible"
      preset="card"
      :title="t('localPublication.open')"
      style="width: min(480px, calc(100vw - 32px))"
      @update:show="value => { if (!busy) visible = value }"
    >
      <p>{{ t('localPublication.help') }}</p>
      <NButton
        class="my-3"
        :loading="loading"
        :disabled="busy"
        @click="refresh"
      >
        {{ t('localPublication.refresh') }}
      </NButton>
      <NAlert
        v-if="error"
        type="error"
        class="mb-3"
        role="alert"
      >
        <p>{{ t('localPublication.' + error) }}</p>
        <NButton
          v-if="error === 'conflict'"
          @click="port = suggestion"
        >
          {{ t('localPublication.suggest', { port: suggestion }) }}
        </NButton>
      </NAlert>
      <p
        v-else-if="!loading && !agents.length"
        role="status"
      >
        {{ t('localPublication.offline') }}
      </p>
      <p
        v-else-if="options.some(option => option.disabled)"
        role="status"
      >
        {{ t('localPublication.update') }}
      </p>
      <label :for="selectId">{{ t('localPublication.agent') }}</label>
      <NSelect
        v-model:value="selected"
        filterable
        :input-props="{ id: selectId, 'aria-label': t('localPublication.agent') }"
        :aria-label="t('localPublication.agent')"
        :loading="loading"
        :options="options"
        :disabled="busy || loading"
      />
      <label class="mt-3 block">
        {{ t('localPublication.port') }}
        <input
          v-model.number="port"
          type="number"
          min="1024"
          max="65535"
          class="na-input w-full p-2"
          :disabled="busy"
        >
      </label>
      <NButton
        class="mt-4"
        type="primary"
        :loading="busy"
        :disabled="!canPublish"
        @click="publish"
      >
        {{ t('localPublication.publish') }}
      </NButton>
    </NModal>
  </div>
</template>

<style scoped>
.publish-button {
  max-width: 100%;
  height: auto;
  min-height: 28px;
  white-space: normal;
}
.publish-button :deep(.n-button__content) {
  white-space: normal;
  overflow-wrap: anywhere;
  padding-block: 4px;
}
</style>
