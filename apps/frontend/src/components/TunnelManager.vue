<script setup lang="ts">
import { matchesForwarding, tunnelEndpoint } from '@/services/tunnel-display'
import { useTunnelTarget } from '@/composables/useTunnelTarget'
import TunnelDeleteDialog from '@/components/TunnelDeleteDialog.vue'
import { useTunnelPresence, uniqueTunnels } from '@/composables/useTunnelPresence'
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { NAlert, NButton, NEmpty, NSpin, NTooltip, NSwitch, NInput, NInputNumber, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { portForwardingService, type PortForwarding, type CreatePortForwardingDto } from '@/services/portForwarding.service'
import { tunnelService } from '@/services/tunnel.service'
import { webAccessService } from '@/services/webAccess.service'
import type { ActiveTunnel } from '@/composables/useTerminal'
import TunnelLocalPublish from '@/components/TunnelLocalPublish.vue'

type TunnelStartupError = { portForwardingId: number; bindAddress?: '127.0.0.1' | '0.0.0.0'; localPort: number; code: string; message: string }

const props = defineProps<{
  hostId:        number | null
  hostName?:     string
  activeTunnels?: { tunnels: ActiveTunnel[]; errors: TunnelStartupError[] }
}>()
const emit = defineEmits<{
  activeTunnelsChange: [state: { tunnels: ActiveTunnel[]; errors: TunnelStartupError[] }]
}>()

const { t } = useI18n()
const message = useMessage()
const liveActiveTunnels = ref<ActiveTunnel[] | null>(null)
const tunnelPresence = useTunnelPresence()
watch(tunnelPresence.tunnels, rows => {
  if (!rows) return
  liveActiveTunnels.value = uniqueTunnels([...rows], props.hostId ?? undefined)
  publishActiveTunnels()
})

// ── Templates (saved config) ──────────────────────────────────────────────────
const templates  = ref<PortForwarding[]>([])
const loading    = ref(false)
const loadError = ref(false)
let hostGeneration = 0
let presenceRequest = 0
onBeforeUnmount(() => { hostGeneration++; presenceRequest++ })
const showForm   = ref(false)
const saving     = ref(false)
const showAdvancedOptions = ref(false)
const editingTemplateId = ref<number | null>(null)
const openingTemplateId = ref<number | null>(null)
const closingTunnelId = ref<string | null>(null)

const bindAddressOptions = [
  { label: '127.0.0.1', value: '127.0.0.1' },
  { label: '0.0.0.0', value: '0.0.0.0' },
] as const

const emptyForm = (): CreatePortForwardingDto => ({ bindAddress: '127.0.0.1', webEnabled: false, webProtocol: 'http', localPort: 0, remoteHost: '127.0.0.1', remotePort: 0, autoStart: false })
const form = ref<CreatePortForwardingDto & { description: string }>(Object.assign(emptyForm(), { description: '' }))

function getErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { message?: string } } }
  return err.response?.data?.message ?? fallback
}

function errorBadge(code: string): { label: string; style: string; } {
  switch (code) {
    case 'TUNNEL_LOCAL_PORT_IN_USE':
      return { label: t('tunnels.errorKinds.portInUse'), style: 'background:rgba(239,68,68,0.16); color:#fca5a5;' }
    case 'AGENT_REQUIRED':
    case 'AGENT_TUNNEL_CONNECT_FAILED':
      return { label: t('tunnels.errorKinds.agent'), style: 'background:rgba(59,130,246,0.16); color:#93c5fd;' }
    case 'PRIVATE_ACCESS_CONNECTOR_OFFLINE':
    case 'PRIVATE_ACCESS_PORT_NOT_ALLOWED':
    case 'PRIVATE_ACCESS_SCOPE_MISMATCH':
      return { label: t('tunnels.errorKinds.privateAccess'), style: 'background:rgba(14,165,233,0.16); color:#7dd3fc;' }
    case 'HOST_FORBIDDEN':
      return { label: t('tunnels.errorKinds.permission'), style: 'background:rgba(245,158,11,0.18); color:#fcd34d;' }
    default:
      return { label: t('tunnels.errorKinds.ssh'), style: 'background:rgba(107,114,128,0.18); color:#d1d5db;' }
  }
}

function routeLabel(method: ActiveTunnel['connectionMethod']  ): string {
  if (method === 'bastion') return 'Bastion'
  if (method === 'user_agent') return t('tunnels.routes.userAgent')
  if (method === 'tenant_agent') return t('tunnels.routes.tenantAgent')
  if (method === 'private_access_connector') return t('tunnels.routes.privateAccess')
  return t('tunnels.routes.direct')
}

function routeBadgeStyle(method: ActiveTunnel['connectionMethod']  ): string {
  if (method === 'private_access_connector') return 'background:rgba(14,165,233,0.16); color:#7dd3fc;'
  if (method === 'user_agent' || method === 'tenant_agent') return 'background:rgba(59,130,246,0.16); color:#93c5fd;'
  return 'background:rgba(107,114,128,0.18); color:#d1d5db;'
}

function errorEndpoint(error: TunnelStartupError): string {
  return `${error.bindAddress ?? '127.0.0.1'}:${error.localPort}`
}

function activeTunnelStatusLabel(tunnel: ActiveTunnel): string {
  if (tunnel.usedPortFallback) {
    return t('tunnels.templateActiveWithFallbackEndpoint', {
      endpoint: tunnelEndpoint(tunnel),
      requested: tunnel.requestedLocalPort,
    })
  }
  return t('tunnels.templateActiveEndpoint', { endpoint: tunnelEndpoint(tunnel) })
}

async function loadTemplates(): Promise<void> {
  if (!props.hostId) return
  const generation = hostGeneration
  loading.value = true
  loadError.value = false
  try {
    const { data } = await portForwardingService.list(props.hostId)
    if (generation === hostGeneration) templates.value = data
  } catch {
    if (generation === hostGeneration) loadError.value = true
  } finally {
    if (generation === hostGeneration) loading.value = false
  }
}

const effectiveActiveTunnels = computed(() => ({
  tunnels: uniqueTunnels(liveActiveTunnels.value ?? props.activeTunnels?.tunnels ?? [], props.hostId ?? undefined),
  errors: props.activeTunnels?.errors ?? [],
}))
const templateById = computed(() => new Map(templates.value.map((template) => [template.id, template] as const)))

const activeTunnelByTemplateId = computed(() => {
  const entries = new Map<number, ActiveTunnel>()
  for (const tunnel of effectiveActiveTunnels.value.tunnels) {
    const templateId = templates.value.find(template => matchesForwarding(tunnel, template))?.id
    if (templateId !== undefined) entries.set(templateId, tunnel)
  }
  return entries
})
const untemplatedActiveTunnels = computed(() => {
  const mappedIds = new Set([...activeTunnelByTemplateId.value.values()].map(tunnel => tunnel.id))
  return effectiveActiveTunnels.value.tunnels.filter(tunnel => !mappedIds.has(tunnel.id))
})

function activeTunnelForTemplate(templateId: number): ActiveTunnel | null {
  return activeTunnelByTemplateId.value.get(templateId) ?? null
}

function activeTunnelLabel(tunnel: ActiveTunnel): string | null {
  if (tunnel.description?.trim()) return tunnel.description.trim()
  const template = typeof tunnel.portForwardingId === 'number' ? templateById.value.get(tunnel.portForwardingId) : null
  if (template?.description?.trim()) return template.description.trim()
  return null
}

function publishActiveTunnels(): void {
  emit('activeTunnelsChange', effectiveActiveTunnels.value)
}

async function refreshActiveTunnels(): Promise<void> {
  if (!props.hostId) {
    liveActiveTunnels.value = []
    publishActiveTunnels()
    return
  }

  const generation = hostGeneration
  const request = ++presenceRequest
  try {
    const { data } = await tunnelService.list()
    if (generation !== hostGeneration || request !== presenceRequest) return
    liveActiveTunnels.value = data.filter((tunnel) => tunnel.hostId === props.hostId)
  } catch {
    if (generation !== hostGeneration || request !== presenceRequest) return
    loadError.value = true
    return
  }
  publishActiveTunnels()
}

watch(() => props.hostId, async () => {
  const generation = ++hostGeneration
  templates.value = []
  liveActiveTunnels.value = null
  closeTemplateForm()
  await loadTemplates()
  if (generation !== hostGeneration) return
  await refreshActiveTunnels()
}, { immediate: true })

async function saveTemplate(): Promise<void> {
  if (saving.value) return
  if (!props.hostId || !form.value.localPort || !form.value.remoteHost || !form.value.remotePort) return
  const generation = hostGeneration
  const templateId = editingTemplateId.value
  saving.value = true
  try {
    const dto: CreatePortForwardingDto = {
      bindAddress: form.value.bindAddress,
      webEnabled:  form.value.webEnabled,
      webProtocol: form.value.webProtocol,
      localPort:   form.value.localPort,
      remoteHost:  form.value.remoteHost,
      remotePort:  form.value.remotePort,
      autoStart:   form.value.autoStart,
      description: form.value.description || undefined,
    }
    if (templateId !== null) {
      const { data } = await portForwardingService.update(props.hostId, templateId, dto)
      if (generation !== hostGeneration) return
      templates.value = templates.value.map((tpl) => tpl.id === templateId ? data : tpl)
    } else {
      const { data } = await portForwardingService.create(props.hostId, dto)
      if (generation !== hostGeneration) return
      templates.value.push(data)
    }
    showForm.value = false
    showAdvancedOptions.value = false
    editingTemplateId.value = null
    form.value = Object.assign(emptyForm(), { description: '' })
    message.success(t('tunnels.templateSaved'))
  } catch (error: unknown) {
    message.error(getErrorMessage(error, t('tunnels.templateError')))
  } finally {
    saving.value = false
  }
}

function openEditTemplate(tpl: PortForwarding): void {
  editingTemplateId.value = tpl.id
  showAdvancedOptions.value = tpl.bindAddress !== '127.0.0.1'
  form.value = {
    description: tpl.description ?? '',
    bindAddress: tpl.bindAddress,
    webEnabled: tpl.webEnabled,
    webProtocol: tpl.webProtocol,
    localPort: tpl.localPort,
    remoteHost: tpl.remoteHost,
    remotePort: tpl.remotePort,
    autoStart: tpl.autoStart,
  }
  showForm.value = true
}

function closeTemplateForm(): void {
  showForm.value = false
  showAdvancedOptions.value = false
  editingTemplateId.value = null
  form.value = Object.assign(emptyForm(), { description: '' })
}

const { testingTarget, targetTestResult, testTarget } = useTunnelTarget(
  () => [showForm.value, editingTemplateId.value, props.hostId, form.value.remoteHost, form.value.remotePort],
  () => ({ ...form.value, hostId: props.hostId }),
  data => data.success ? message.success(data.message) : message.warning(data.message),
  error => message.error(getErrorMessage(error, t('tunnels.testError'))),
)

const updatingAutoStart = ref<Set<number>>(new Set())
async function toggleAutoStart(tpl: PortForwarding, next: boolean): Promise<void> {
  if (!props.hostId || updatingAutoStart.value.has(tpl.id)) return
  updatingAutoStart.value.add(tpl.id)
  try {
    const { data } = await portForwardingService.update(props.hostId, tpl.id, { autoStart: next })
    tpl.autoStart = data.autoStart
  } catch (error: unknown) {
    message.error(getErrorMessage(error, t('common.error')))
  } finally {
    updatingAutoStart.value.delete(tpl.id)
  }
}

const deleting = ref<PortForwarding | null>(null)
watch(() => props.hostId, () => { deleting.value = null })
function removed(id: number): void {
  deleting.value = null
  templates.value = templates.value.filter(row => row.id !== id)
}
function forgetTunnel(id: string): void {
  liveActiveTunnels.value = effectiveActiveTunnels.value.tunnels.filter(row => row.id !== id)
  publishActiveTunnels()
}
function updatePublication(updated: ActiveTunnel): void {
  if (updated.hostId !== props.hostId) return
  liveActiveTunnels.value = effectiveActiveTunnels.value.tunnels.map(row => row.id === updated.id ? updated : row)
  publishActiveTunnels()
}

// ── Active tunnels ────────────────────────────────────────────────────────────
async function openTunnelFromTemplate(tpl: PortForwarding): Promise<void> {
  if (!props.hostId || openingTemplateId.value !== null || activeTunnelForTemplate(tpl.id)) return
  const generation = hostGeneration
  presenceRequest++
  openingTemplateId.value = tpl.id
  try {
    const { data } = await tunnelService.create({
      hostId: props.hostId,
      bindAddress: tpl.bindAddress,
      portForwardingId: tpl.id,
      localPort: tpl.localPort,
      remoteHost: tpl.remoteHost,
      remotePort: tpl.remotePort,
      ...(tpl.description?.trim() && { description: tpl.description.trim() }),
    })
    if (generation !== hostGeneration) return
    liveActiveTunnels.value = [
      ...(liveActiveTunnels.value ?? effectiveActiveTunnels.value.tunnels).filter((tunnel) => tunnel.id !== data.id),
      data,
    ]
    publishActiveTunnels()
    if (data.usedPortFallback) {
      message.info(t('tunnelFlow.fallback', {
        assigned: data.assignedLocalPort,
        requested: data.requestedLocalPort,
      }))
    } else {
      message.success(t('tunnels.created'))
    }
  } catch (error: unknown) {
    message.error(getErrorMessage(error, t('tunnels.createError')))
  } finally {
    openingTemplateId.value = null
  }
}

async function closeTunnel(id: string): Promise<void> {
  if (closingTunnelId.value !== null) return
  closingTunnelId.value = id
  const generation = hostGeneration
  presenceRequest++
  try {
    await tunnelService.close(id)
    if (generation !== hostGeneration) return
    liveActiveTunnels.value = effectiveActiveTunnels.value.tunnels.filter(tunnel => tunnel.id !== id)
    publishActiveTunnels()
    await refreshActiveTunnels()
    message.success(t('tunnels.closed'))
  } catch (error: unknown) {
    message.error(getErrorMessage(error, t('tunnels.closeError')))
  } finally { closingTunnelId.value = null }
}

async function openWebAccess(templateId: number): Promise<void> {
  try {
    const { data } = await webAccessService.createLink(templateId)
    await refreshActiveTunnels()
    if (data.usedPortFallback) {
      message.info(t('tunnels.webOpenReadyWithFallback', {
        assigned: data.assignedLocalPort,
        requested: data.requestedLocalPort,
      }))
    } else {
      message.success(t('tunnels.webOpenReady', { port: data.assignedLocalPort }))
    }
    window.open(data.url, '_blank', 'noopener,noreferrer')
  } catch (error: unknown) {
    message.error(getErrorMessage(error, t('tunnels.webOpenError')))
  }
}

async function copyTunnelEndpoint(tunnel: ActiveTunnel): Promise<void> {
  try {
    await navigator.clipboard.writeText(tunnelEndpoint(tunnel))
    if (tunnel.usedPortFallback) {
      message.success(t('tunnels.endpointCopiedWithFallbackEndpoint', {
        endpoint: tunnelEndpoint(tunnel),
        requested: tunnel.requestedLocalPort,
      }))
    } else {
      message.success(t('tunnels.endpointCopiedEndpoint', { endpoint: tunnelEndpoint(tunnel) }))
    }
  } catch {
    message.error(t('tunnels.endpointCopyError'))
  }
}
</script>

<template>
  <div class="flex flex-col h-full bg-[#18181c] border-l border-gray-800">
    <TunnelDeleteDialog
      v-if="deleting"
      :saved="deleting"
      :tunnels="effectiveActiveTunnels.tunnels"
      @cancel="deleting = null"
      @removed="removed"
      @closed="forgetTunnel"
    />
    <!-- Header -->
    <div
      class="flex items-center gap-2 px-3 py-2 border-b border-gray-800 shrink-0"
      style="height:36px;"
    >
      <span class="text-xs font-semibold text-gray-300 flex-1">{{ $t('tunnels.title') }}</span>
      <NButton
        size="tiny"
        type="primary"
        :disabled="!hostId"
        @click="showForm ? closeTemplateForm() : (showForm = true)"
      >
        + {{ $t('tunnels.new') }}
      </NButton>
    </div>

    <NAlert
      v-if="loadError || tunnelPresence.unavailable.value"
      type="warning"
      class="m-2"
      data-tunnel-load-error="true"
    >
      {{ t('tunnels.refreshError') }}
      <NButton
        size="tiny"
        :loading="loading"
        @click="loadTemplates().then(refreshActiveTunnels)"
      >
        {{ t('tunnels.retry') }}
      </NButton>
    </NAlert>
    <!-- Add form -->
    <div
      v-if="showForm"
      class="p-3 border-b border-gray-800 shrink-0 bg-[#111113] space-y-2"
    >
      <NAlert
        v-if="editingTemplateId && activeTunnelForTemplate(editingTemplateId)"
        type="warning"
      >
        {{ t('tunnelFlow.editActive') }}
      </NAlert>
      <p class="text-xs font-semibold text-gray-200">
        {{ editingTemplateId !== null ? $t('common.edit') : $t('tunnels.formTitle') }}
      </p>

      <div class="flex items-center gap-2">
        <span class="text-[11px] text-gray-400 w-20 shrink-0">{{ $t('tunnels.localPort') }}</span>
        <NInputNumber
          v-model:value="form.localPort"
          :min="1024"
          :max="65535"
          size="small"
          class="flex-1"
          placeholder="8080"
        />
      </div>
      <p class="text-[10px] text-gray-500 -mt-1 pl-[88px]">
        {{ $t('tunnels.localPortHelp') }}
      </p>
      <div class="flex items-center gap-2">
        <span class="text-[11px] text-gray-400 w-20 shrink-0">{{ $t('tunnels.remoteHost') }}</span>
        <NInput
          v-model:value="form.remoteHost"
          size="small"
          class="flex-1"
          :placeholder="$t('tunnels.remoteHostPlaceholder')"
        />
      </div>
      <p class="text-[10px] text-gray-500">
        {{ $t('tunnels.remoteHostHelp') }}
      </p>
      <div class="flex items-center gap-2">
        <span class="text-[11px] text-gray-400 w-20 shrink-0">{{ $t('tunnels.remotePort') }}</span>
        <NInputNumber
          v-model:value="form.remotePort"
          :min="1"
          :max="65535"
          size="small"
          class="flex-1"
          placeholder="3306"
        />
      </div>
      <div class="flex items-center gap-2">
        <span class="text-[11px] text-gray-400 w-20 shrink-0">{{ $t('tunnels.description') }}</span>
        <NInput
          v-model:value="form.description"
          size="small"
          class="flex-1"
          :placeholder="$t('tunnels.descriptionHint')"
        />
      </div>
      <div class="flex items-center gap-2">
        <span class="text-[11px] text-gray-400 w-20 shrink-0">{{ $t('tunnels.webEnabled') }}</span>
        <NSwitch
          v-model:value="form.webEnabled"
          size="small"
        />
      </div>
      <div
        v-if="form.webEnabled"
        class="flex items-center gap-2"
      >
        <span class="text-[11px] text-gray-400 w-20 shrink-0">{{ $t('tunnels.webProtocol') }}</span>
        <select
          v-model="form.webProtocol"
          :aria-label="$t('tunnels.webProtocol')"
          class="flex-1 rounded border border-gray-700 bg-[#18181c] px-2 py-1 text-xs text-gray-200"
        >
          <option value="http">
            HTTP
          </option>
          <option value="https">
            HTTPS
          </option>
        </select>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-[11px] text-gray-400 w-20 shrink-0">{{ $t('tunnels.autoStart') }}</span>
        <NSwitch
          v-model:value="form.autoStart"
          size="small"
        />
        <span class="text-[11px] text-gray-500">{{ $t('tunnels.autoStartHint') }}</span>
      </div>
      <div class="border border-gray-800 rounded bg-[#0d0d0f] px-2 py-2">
        <button
          type="button"
          class="flex w-full items-center justify-between text-left"
          @click="showAdvancedOptions = !showAdvancedOptions"
        >
          <span class="text-[11px] text-gray-300">{{ $t('tunnels.advancedTitle') }}</span>
          <span class="text-[10px] text-gray-500">{{ showAdvancedOptions ? '▲' : '▼' }}</span>
        </button>
        <div
          v-if="showAdvancedOptions"
          class="mt-2 flex items-center gap-2"
        >
          <span class="text-[11px] text-gray-400 w-20 shrink-0">{{ $t('tunnels.bindAddress') }}</span>
          <select
            v-model="form.bindAddress"
            :aria-label="$t('tunnels.bindAddress')"
            class="flex-1 rounded border border-gray-700 bg-[#18181c] px-2 py-1 text-xs text-gray-200"
          >
            <option
              v-for="option in bindAddressOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </div>
      </div>
      <p
        v-if="form.webEnabled"
        class="text-[10px] text-gray-500"
      >
        {{ $t('tunnels.webEnabledNote') }}
      </p>
      <p
        v-if="form.localPort && form.remoteHost && form.remotePort"
        class="text-[11px] text-blue-400 font-mono"
      >
        {{ form.bindAddress }}:{{ form.localPort }} → {{ form.remoteHost }}:{{ form.remotePort }}
      </p>
      <div
        v-if="form.remoteHost && form.remotePort"
        class="rounded border border-gray-800 bg-[#0d0d0f] px-2 py-2 space-y-1"
      >
        <div class="text-[11px] font-semibold text-gray-300">
          {{ $t('tunnels.accessHowTitle') }}
        </div>
        <div class="text-[11px] text-gray-400">
          {{ $t('tunnels.accessHowDescription', { port: form.localPort || $t('tunnels.activePortPending'), host: form.remoteHost, remotePort: form.remotePort }) }}
        </div>
      </div>
      <p class="text-[10px] text-gray-500">
        {{ form.bindAddress === '0.0.0.0' ? $t('tunnels.bindAddressWarnPublic') : $t('tunnels.bindAddressWarnLocal') }}
      </p>
      <div class="flex gap-2 justify-end pt-1">
        <NButton
          size="small"
          @click="closeTemplateForm"
        >
          {{ $t('common.cancel') }}
        </NButton>
        <NButton
          size="small"
          secondary
          :loading="testingTarget"
          :disabled="!form.remoteHost || !form.remotePort"
          @click="testTarget"
        >
          {{ $t('tunnels.testTarget') }}
        </NButton>
        <NButton
          size="small"
          type="primary"
          :loading="saving"
          @click="saveTemplate"
        >
          {{ $t('tunnels.save') }}
        </NButton>
      </div>
      <div
        v-if="targetTestResult"
        class="rounded border px-2 py-2 text-[11px]"
        :class="targetTestResult.success ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100' : 'border-amber-500/30 bg-amber-500/10 text-amber-100'"
      >
        <div>{{ targetTestResult.message }}</div>
        <div class="mt-1 text-[10px] opacity-80">
          {{ routeLabel(targetTestResult.connectionMethod) }}
          <span v-if="targetTestResult.latencyMs !== null"> · {{ targetTestResult.latencyMs }}ms</span>
        </div>
      </div>
    </div>

    <div class="flex-1 overflow-y-auto">
      <!-- ── Runtime exceptions: ad-hoc active tunnels and startup errors ─── -->
      <div
        v-if="untemplatedActiveTunnels.length || effectiveActiveTunnels.errors.length"
        class="border-b border-gray-800"
      >
        <div
          v-if="untemplatedActiveTunnels.length"
          class="px-3 py-2 flex items-center gap-2"
        >
          <span class="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider">{{ $t('tunnels.otherActive') }}</span>
        </div>
        <div
          v-for="tun in untemplatedActiveTunnels"
          :key="tun.id"
          class="px-3 py-2 hover:bg-[#1e1e22] group flex flex-wrap items-start gap-2 transition-colors"
        >
          <span class="w-2 h-2 rounded-full bg-green-400 shrink-0 mt-1" />
          <div class="flex-1 min-w-0">
            <div
              v-if="activeTunnelLabel(tun)"
              class="text-[11px] text-gray-300 truncate mb-0.5"
            >
              {{ activeTunnelLabel(tun) }}
            </div>
            <div class="mb-1">
              <span
                class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                :style="routeBadgeStyle(tun.connectionMethod)"
              >
                {{ routeLabel(tun.connectionMethod) }}
              </span>
            </div>
            <div class="mb-1 text-[10px] text-gray-500">
              {{ $t('tunnels.accessEndpointHint') }}
            </div>
            <div class="font-mono text-[11px] text-blue-300">
              {{ tunnelEndpoint(tun) }}
              <span class="text-gray-500 mx-1">→</span>
              {{ tun.remoteHost }}:{{ tun.remotePort }}
            </div>
            <div
              v-if="tun.usedPortFallback"
              class="mt-1 text-[10px] text-amber-300"
            >
              {{ $t('tunnels.assignedPortWithFallback', { requested: tun.requestedLocalPort, assigned: tun.assignedLocalPort }) }}
            </div>
            <div
              v-else
              class="mt-1 text-[10px] text-gray-500"
            >
              {{ $t('tunnels.assignedPort', { port: tun.assignedLocalPort }) }}
            </div>
          </div>
          <NTooltip
            trigger="hover"
            placement="left"
          >
            <template #trigger>
              <NButton
                size="tiny"
                text
                class=" shrink-0"
                style="color:#60a5fa;"
                @click="copyTunnelEndpoint(tun)"
              >
                ⧉
              </NButton>
            </template>
            {{ $t('tunnels.copyEndpoint') }}
          </NTooltip>
          <NButton
            size="tiny"
            secondary
            type="error"
            class="shrink-0"
            @click="closeTunnel(tun.id)"
          >
            {{ $t('tunnels.stop') }}
          </NButton>
          <TunnelLocalPublish
            :tunnel="tun"
            @updated="updatePublication"
          />
        </div>

        <div
          v-if="effectiveActiveTunnels.errors.length"
          class="px-3 py-2 flex items-center gap-2"
        >
          <span class="text-[11px] font-semibold text-red-300 uppercase tracking-wider">{{ $t('tunnels.startupErrors') }}</span>
        </div>
        <div
          v-for="err in effectiveActiveTunnels.errors"
          :key="err.portForwardingId"
          class="px-3 py-2 flex items-start gap-2"
        >
          <span class="w-2 h-2 rounded-full bg-red-400 shrink-0 mt-1" />
          <div class="flex-1 min-w-0">
            <div class="mb-1">
              <span
                class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                :style="errorBadge(err.code).style"
              >
                {{ errorBadge(err.code).label }}
              </span>
            </div>
            <div class="font-mono text-[11px] text-red-300">
              {{ errorEndpoint(err) }}
            </div>
            <div class="text-[10px] text-gray-500 truncate">
              {{ err.message }}
            </div>
          </div>
        </div>
      </div>

      <!-- ── Configured templates ───────────────────────────────────────── -->
      <div class="px-3 py-2">
        <span class="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">{{ $t('tunnels.configured') }}</span>
      </div>

      <NSpin
        v-if="loading"
        class="flex items-center justify-center py-6"
      />

      <NEmpty
        v-else-if="templates.length === 0"
        :description="$t('tunnels.emptyTemplates')"
        class="py-6"
      >
        <template #extra>
          <p class="text-xs text-gray-500 text-center max-w-[220px] mx-auto">
            {{ $t('tunnels.emptyTemplatesHint') }}
          </p>
        </template>
      </NEmpty>

      <div
        v-else
        class="divide-y divide-gray-800/50"
      >
        <div
          v-for="tpl in templates"
          :key="tpl.id"
          class="px-3 py-3 group transition-colors"
          :class="activeTunnelForTemplate(tpl.id)
            ? 'bg-emerald-500/5 ring-1 ring-inset ring-emerald-400/20'
            : 'hover:bg-[#1e1e22]'"
        >
          <div class="flex items-start gap-3">
            <div class="flex-1 min-w-0">
              <div class="flex flex-wrap items-center gap-1.5 mb-1">
                <span
                  v-if="tpl.description"
                  class="text-[11px] font-medium text-gray-200 truncate max-w-[150px]"
                >{{ tpl.description }}</span>
                <span
                  v-if="activeTunnelForTemplate(tpl.id)"
                  class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                  style="background:rgba(34,197,94,0.16); color:#86efac;"
                >
                  {{ $t('tunnels.statusActive') }}
                </span>
                <span
                  v-else
                  class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                  style="background:rgba(107,114,128,0.18); color:#d1d5db;"
                >
                  {{ $t('tunnels.statusSaved') }}
                </span>
                <span
                  v-if="activeTunnelForTemplate(tpl.id)"
                  class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                  :style="routeBadgeStyle(activeTunnelForTemplate(tpl.id)!.connectionMethod)"
                >
                  {{ routeLabel(activeTunnelForTemplate(tpl.id)!.connectionMethod) }}
                </span>
                <span
                  v-if="tpl.autoStart"
                  class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                  style="background:rgba(34,197,94,0.12); color:#86efac;"
                >
                  {{ $t('tunnels.autoStartShort') }}
                </span>
                <span
                  v-if="tpl.webEnabled"
                  class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide"
                  style="background:rgba(59,130,246,0.16); color:#93c5fd;"
                >
                  {{ $t('tunnels.webEnabledBadge', { protocol: tpl.webProtocol.toUpperCase() }) }}
                </span>
              </div>
              <div
                class="font-mono text-[11px]"
                :class="activeTunnelForTemplate(tpl.id) ? 'text-blue-300' : 'text-gray-400'"
              >
                {{ activeTunnelForTemplate(tpl.id) ? tunnelEndpoint(activeTunnelForTemplate(tpl.id)!) : `${tpl.bindAddress}:${tpl.localPort}` }}
                <span class="text-gray-600 mx-1">→</span>
                {{ tpl.remoteHost }}:{{ tpl.remotePort }}
              </div>
              <div
                v-if="activeTunnelForTemplate(tpl.id)"
                class="mt-1 text-[10px] text-gray-500"
              >
                {{ activeTunnelStatusLabel(activeTunnelForTemplate(tpl.id)!) }}
              </div>
            </div>
            <div class="flex flex-wrap justify-end items-center gap-1.5 shrink-0 max-w-[132px]">
              <NButton
                v-if="!activeTunnelForTemplate(tpl.id)"
                size="tiny"
                secondary
                type="primary"
                class="shrink-0"
                :loading="openingTemplateId === tpl.id"
                @click="openTunnelFromTemplate(tpl)"
              >
                {{ $t('tunnels.start') }}
              </NButton>
              <NButton
                v-else
                size="tiny"
                secondary
                type="error"
                class="shrink-0"
                @click="closeTunnel(activeTunnelForTemplate(tpl.id)!.id)"
              >
                {{ $t('tunnels.stop') }}
              </NButton>
              <NTooltip
                v-if="activeTunnelForTemplate(tpl.id)"
                trigger="hover"
                placement="top"
              >
                <template #trigger>
                  <NButton
                    size="tiny"
                    text
                    style="color:#60a5fa;"
                    @click="copyTunnelEndpoint(activeTunnelForTemplate(tpl.id)!)"
                  >
                    ⧉
                  </NButton>
                </template>
                {{ $t('tunnels.copyEndpoint') }}
              </NTooltip>
              <NButton
                v-if="tpl.webEnabled && activeTunnelForTemplate(tpl.id)"
                size="tiny"
                quaternary
                type="info"
                class="px-1.5"
                @click="openWebAccess(tpl.id)"
              >
                {{ $t('tunnels.webAction') }}
              </NButton>
              <NButton
                size="tiny"
                text
                style="color:#9ca3af;"
                @click="openEditTemplate(tpl)"
              >
                {{ $t('common.edit') }}
              </NButton>
              <NTooltip
                trigger="hover"
                placement="top"
              >
                <template #trigger>
                  <NSwitch
                    :value="tpl.autoStart"
                    size="small"
                    :loading="updatingAutoStart.has(tpl.id)"
                    :disabled="updatingAutoStart.has(tpl.id)"
                    :aria-label="$t('tunnels.autoStart')"
                    @update:value="toggleAutoStart(tpl, $event)"
                  />
                </template>
                {{ tpl.autoStart ? $t('tunnels.autoStartOn') : $t('tunnels.autoStartOff') }}
              </NTooltip>
              <NButton
                size="tiny"
                text
                style="color:#6b7280;"
                :aria-label="t('common.delete')"
                @click="deleting = tpl"
              >
                ✕
              </NButton>
            </div>
          </div>
          <TunnelLocalPublish
            v-if="activeTunnelForTemplate(tpl.id)"
            :key="activeTunnelForTemplate(tpl.id)!.id"
            :tunnel="activeTunnelForTemplate(tpl.id)!"
            @updated="updatePublication"
          />
        </div>
      </div>
    </div>
  </div>
</template>
