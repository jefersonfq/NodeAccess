<script setup lang="ts">
import { matchesForwarding, tunnelEndpoint } from '@/services/tunnel-display'
import { useTunnelTarget } from '@/composables/useTunnelTarget'
import TunnelDeleteDialog from '@/components/TunnelDeleteDialog.vue'
import { useTunnelPresence, uniqueTunnels } from '@/composables/useTunnelPresence'
import { ref, computed, onMounted, watch, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  NAlert, NButton, NInput, NSwitch, NSpin, NModal, useMessage,
  NSelect,
} from 'naive-ui'
import { useI18n } from 'vue-i18n'
import {
  portForwardingService,
  type PortForwardingWithHost,
  type CreatePortForwardingDto,
} from '@/services/portForwarding.service'
import TunnelLocalPublish from '@/components/TunnelLocalPublish.vue'
import TunnelHelp from '@/components/tunnels/TunnelHelp.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadProblem from '@/components/ui/LoadProblem.vue'
import { useLoadState } from '@/composables/useLoadState'
import { actionErrorKey } from '@/services/action-error'
import HelpButton from '@/components/ui/HelpButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import RowMenu from '@/components/ui/RowMenu.vue'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import type { RowAction } from '@/components/ui/row-menu'
import { hostService } from '@/services/host.service'
import { webAccessService } from '@/services/webAccess.service'
import { featuresService } from '@/services/features.service'
import { tunnelService, type TunnelInfo } from '@/services/tunnel.service'
import { useAuthStore } from '@/stores/auth'
import type { HostPublic } from '@nodeaccess/shared'

const { t } = useI18n()
const message    = useMessage()
const router     = useRouter()
const route      = useRoute()
const auth       = useAuthStore()

function updatePublication(updated: TunnelInfo): void {
  activeTunnels.value = activeTunnels.value.map(tunnel => tunnel.id === updated.id ? updated : tunnel)
}

// ── State ─────────────────────────────────────────────────────────────────────

const forwardings = ref<PortForwardingWithHost[]>([])
const activeTunnels = ref<TunnelInfo[]>([])
const tunnelPresence = useTunnelPresence()
watch(tunnelPresence.tunnels, rows => { if (rows) activeTunnels.value = uniqueTunnels([...rows]) })
const hosts = ref<HostPublic[]>([])
const loading     = ref(false)
const { failed: loadError, loadedAt, succeed, fail } = useLoadState(() => load())
let loadRequest = 0
onBeforeUnmount(() => { loadRequest++ })
const portForwardingLicensed = ref(true)
const canManageForwardings = computed(() => auth.isAdmin)
const search      = ref('')
const selectedHostFilterId = ref<number | null>(null)
const selectedHostFilterName = ref('')

const showModal   = ref(false)
const modalHostId = ref(0)
const modalHostName = ref('')
const editId      = ref<number | null>(null)
const saving      = ref(false)
const openingTunnelId = ref<number | null>(null)
const closingTunnelId = ref<string | null>(null)
const showAdvancedOptions = ref(false)
const selectedTemplate = ref('custom')
const adjustedLocalPortFrom = ref<number | null>(null)
const form        = ref<CreatePortForwardingDto & { description: string }>({
  description: '', bindAddress: '127.0.0.1', webEnabled: false, webProtocol: 'http', localPort: 3306, remoteHost: '127.0.0.1', remotePort: 3306, autoStart: false,
})

interface ForwardingTemplate {
  key: string
  localPort: number
  remoteHost: string
  remotePort: number
  webEnabled: boolean
  webProtocol: 'http' | 'https'
  autoStart: boolean
}

const forwardingTemplates: ForwardingTemplate[] = [
  { key: 'mysql', localPort: 13306, remoteHost: '127.0.0.1', remotePort: 3306, webEnabled: false, webProtocol: 'http', autoStart: false },
  { key: 'postgres', localPort: 15432, remoteHost: '127.0.0.1', remotePort: 5432, webEnabled: false, webProtocol: 'http', autoStart: false },
  { key: 'sqlserver', localPort: 11433, remoteHost: '127.0.0.1', remotePort: 1433, webEnabled: false, webProtocol: 'http', autoStart: false },
  { key: 'redis', localPort: 16379, remoteHost: '127.0.0.1', remotePort: 6379, webEnabled: false, webProtocol: 'http', autoStart: false },
  { key: 'mongodb', localPort: 17017, remoteHost: '127.0.0.1', remotePort: 27017, webEnabled: false, webProtocol: 'http', autoStart: false },
  { key: 'http', localPort: 18080, remoteHost: '127.0.0.1', remotePort: 80, webEnabled: true, webProtocol: 'http', autoStart: false },
  { key: 'https', localPort: 18443, remoteHost: '127.0.0.1', remotePort: 443, webEnabled: true, webProtocol: 'https', autoStart: false },
  { key: 'rdp', localPort: 13389, remoteHost: '127.0.0.1', remotePort: 3389, webEnabled: false, webProtocol: 'http', autoStart: false },
  { key: 'custom', localPort: 10000, remoteHost: '127.0.0.1', remotePort: 10000, webEnabled: false, webProtocol: 'http', autoStart: false },
]

const bindAddressOptions = [
  { label: '127.0.0.1', value: '127.0.0.1' },
  { label: '0.0.0.0', value: '0.0.0.0' },
] as const

const templateOptions = computed(() =>
  forwardingTemplates.map((template) => ({
    label: t(`forwardingsPage.templates.${template.key}.label`),
    value: template.key,
  })),
)
const selectedTemplateLabel = computed(() =>
  t(`forwardingsPage.templates.${selectedTemplate.value}.label`),
)

function tunnelRouteLabel(method: TunnelInfo['connectionMethod']  ): string {
  if (method === 'bastion') return 'Bastion'
  if (method === 'user_agent') return t('tunnels.routes.userAgent')
  if (method === 'tenant_agent') return t('tunnels.routes.tenantAgent')
  if (method === 'private_access_connector') return t('tunnels.routes.privateAccess')
  return t('tunnels.routes.direct')
}

function hostRouteLabel(mode?: PortForwardingWithHost['hostConnectionMode']): string {
  if (mode === 'AUTO') return t('tunnelFlow.auto')
  if (mode === 'AGENT_USER') return t('tunnels.routes.userAgent')
  if (mode === 'AGENT' || mode === 'AGENT_TENANT_FALLBACK') return t('tunnelFlow.agentPolicy')
  if (mode === 'PRIVATE_ACCESS_CONNECTOR') return t('tunnels.routes.privateAccess')
  return t('tunnels.routes.direct')
}

const localPortConflict = computed(() =>
  isLocalPortInUse(form.value.localPort, form.value.bindAddress ?? '127.0.0.1'),
)
const canSave = computed(() =>
  modalHostId.value > 0
  && !localPortConflict.value
  && Number.isFinite(form.value.localPort)
  && Number.isFinite(form.value.remotePort)
  && !!form.value.remoteHost.trim(),
)
const hostOptions = computed(() =>
  [
    ...hosts.value.map((host) => ({
      label: `${host.name} · ${host.ip}`,
      value: host.id,
    })),
    ...(modalHostId.value > 0 && !hosts.value.some((host) => host.id === modalHostId.value)
      ? [{
          label: modalHostName.value || t('forwardingsPage.selectedHostFallback', { id: modalHostId.value }),
          value: modalHostId.value,
        }]
      : []),
  ],
)

function getErrorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { message?: string } } }
  const known = actionErrorKey(error)
  return err.response?.data?.message ?? (known ? t(known) : fallback)
}

// ── Data ──────────────────────────────────────────────────────────────────────

async function loadSelectableHosts(): Promise<{ data: Awaited<ReturnType<typeof hostService.list>>['data'] }> {
  const first = await hostService.list({ page: 1, limit: 500 })
  const rows = [...first.data.data]
  // Respect the server's effective page size, including deployments that cap it.
  const limit = first.data.limit || 500
  for (let page = 2; rows.length < first.data.total; page++) {
    const next = await hostService.list({ page, limit })
    if (!next.data.data.length) break
    rows.push(...next.data.data)
  }
  return { data: { ...first.data, data: rows } }
}

async function load(): Promise<void> {
  const request = ++loadRequest
  loading.value = true
  try {
    const features = await featuresService.get()
    if (request !== loadRequest) return
    portForwardingLicensed.value = features.portForwardingLicensed
    if (!portForwardingLicensed.value) {
      forwardings.value = []
      activeTunnels.value = []
      succeed()
      return
    }
    const [{ data: forwardingData }, { data: tunnelData }, { data: hostData }] = await Promise.all([
      portForwardingService.listAll(), tunnelService.list(), loadSelectableHosts(),
    ])
    if (request !== loadRequest) return
    forwardings.value = forwardingData
    activeTunnels.value = tunnelData
    hosts.value = hostData.data
    succeed()
  } catch { if (request === loadRequest) fail() }
  finally { if (request === loadRequest) loading.value = false }
}

onMounted(load)
onMounted(() => {
  syncHostFilterFromRoute()
  void maybeOpenCreateFromRoute()
})
watch(() => route.query.hostId, () => {
  syncHostFilterFromRoute()
})
watch(() => route.query.hostName, () => {
  syncHostFilterFromRoute()
})
watch(() => route.query.createHostId, async () => {
  await maybeOpenCreateFromRoute()
})
// ── Grouped by host ───────────────────────────────────────────────────────────

interface HostGroup {
  hostId:   number
  hostName: string
  hostIp:   string
  items:    PortForwardingWithHost[]
}

const groups = computed<HostGroup[]>(() => {
  const q = search.value.toLowerCase()
  const map = new Map<number, HostGroup>()

  for (const fw of forwardings.value) {
    if (selectedHostFilterId.value !== null && fw.hostId !== selectedHostFilterId.value) continue

    if (q && !(
      fw.hostName.toLowerCase().includes(q) ||
      fw.hostIp.toLowerCase().includes(q) ||
      fw.remoteHost.toLowerCase().includes(q) ||
      (fw.description ?? '').toLowerCase().includes(q)
    )) continue

    if (!map.has(fw.hostId)) {
      map.set(fw.hostId, { hostId: fw.hostId, hostName: fw.hostName, hostIp: fw.hostIp, items: [] })
    }
    map.get(fw.hostId)!.items.push(fw)
  }
  return [...map.values()].sort((a, b) => a.hostName.localeCompare(b.hostName))
})

// ── Toggle autoStart ──────────────────────────────────────────────────────────

const updatingAutoStart = ref<Set<number>>(new Set())
async function toggleAutoStart(fw: PortForwardingWithHost, next: boolean): Promise<void> {
  if (!portForwardingLicensed.value || !canManageForwardings.value || updatingAutoStart.value.has(fw.id)) return
  updatingAutoStart.value.add(fw.id)
  try {
    const { data } = await portForwardingService.update(fw.hostId, fw.id, { autoStart: next })
    fw.autoStart = data.autoStart
  } catch (error: unknown) {
    message.error(getErrorMessage(error, t('tunnels.templateError')))
  } finally {
    updatingAutoStart.value.delete(fw.id)
  }
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

function openCreate(hostId: number, hostName = ''): void {
  if (!portForwardingLicensed.value || !canManageForwardings.value) return
  modalHostId.value = hostId
  modalHostName.value = hostName
  editId.value      = null
  showAdvancedOptions.value = false
  selectedTemplate.value = 'mysql'
  applyTemplate('mysql')
  showModal.value   = true
}

function openCreateFromPage(): void {
  const fallbackHost = selectedHostFilterId.value
    ? hosts.value.find((host) => host.id === selectedHostFilterId.value)
    : hosts.value[0]
  openCreate(fallbackHost?.id ?? selectedHostFilterId.value ?? 0, fallbackHost?.name ?? selectedHostFilterName.value)
}

function updateModalHost(hostId: number | null): void {
  modalHostId.value = hostId ?? 0
  const host = hosts.value.find((item) => item.id === modalHostId.value)
  modalHostName.value = host?.name ?? ''
  applyTemplate(selectedTemplate.value)
}

async function maybeOpenCreateFromRoute(): Promise<void> {
  if (!canManageForwardings.value) return
  const raw = route.query.createHostId
  if (!raw) return

  const hostId = Number(Array.isArray(raw) ? raw[0] : raw)
  if (!Number.isFinite(hostId) || hostId <= 0) return
  const rawName = route.query.createHostName
  const hostName = Array.isArray(rawName) ? rawName[0] : rawName

  openCreate(hostId, typeof hostName === 'string' ? hostName : '')

  const query = { ...route.query }
  delete query.createHostId
  delete query.createHostName
  await router.replace({ query })
}

function syncHostFilterFromRoute(): void {
  const rawId = route.query.hostId
  const hostId = Number(Array.isArray(rawId) ? rawId[0] : rawId)
  selectedHostFilterId.value = Number.isFinite(hostId) && hostId > 0 ? hostId : null

  const rawName = route.query.hostName
  const hostName = Array.isArray(rawName) ? rawName[0] : rawName
  selectedHostFilterName.value = typeof hostName === 'string' ? hostName : ''
}

async function clearHostFilter(): Promise<void> {
  const query = { ...route.query }
  delete query.hostId
  delete query.hostName
  await router.replace({ query })
}

function openEdit(fw: PortForwardingWithHost): void {
  if (!portForwardingLicensed.value || !canManageForwardings.value) return
  modalHostId.value = fw.hostId
  modalHostName.value = fw.hostName
  editId.value      = fw.id
  showAdvancedOptions.value = fw.bindAddress !== '127.0.0.1'
  selectedTemplate.value = findTemplateKey(fw)
  adjustedLocalPortFrom.value = null
  form.value        = {
    description: fw.description ?? '',
    bindAddress: fw.bindAddress,
    webEnabled: fw.webEnabled,
    webProtocol: fw.webProtocol,
    localPort:   fw.localPort,
    remoteHost:  fw.remoteHost,
    remotePort:  fw.remotePort,
    autoStart:   fw.autoStart,
  }
  showModal.value = true
}

function findTemplateKey(fw: PortForwardingWithHost): string {
  const template = forwardingTemplates.find((item) =>
    item.remoteHost === fw.remoteHost
    && item.remotePort === fw.remotePort
    && item.webEnabled === fw.webEnabled
    && (!item.webEnabled || item.webProtocol === fw.webProtocol),
  )
  return template?.key ?? 'custom'
}

function bindAddressesConflict(a: '127.0.0.1' | '0.0.0.0', b: '127.0.0.1' | '0.0.0.0'): boolean {
  return a === b || a === '0.0.0.0' || b === '0.0.0.0'
}

function isLocalPortInUse(port: number, bindAddress: '127.0.0.1' | '0.0.0.0'): boolean {
  if (!Number.isFinite(port) || port <= 0) return false
  return forwardings.value.some((fw) =>
    fw.id !== editId.value
    && fw.localPort === port
    && bindAddressesConflict(fw.bindAddress, bindAddress),
  )
}

function findAvailableLocalPort(preferredPort: number, bindAddress: '127.0.0.1' | '0.0.0.0'): number {
  let port = preferredPort
  while (port <= 65535 && isLocalPortInUse(port, bindAddress)) {
    port += 1
  }
  return port <= 65535 ? port : preferredPort
}

function updateLocalPort(value: string): void {
  form.value.localPort = Number(value)
  adjustedLocalPortFrom.value = null
}

function applyTemplate(key: string): void {
  const template = forwardingTemplates.find((item) => item.key === key) ?? forwardingTemplates[forwardingTemplates.length - 1]
  const bindAddress = form.value.bindAddress ?? '127.0.0.1'
  const localPort = findAvailableLocalPort(template.localPort, bindAddress)
  const autoStart = editId.value !== null ? form.value.autoStart : template.autoStart
  const webEnabled = editId.value !== null ? form.value.webEnabled : template.webEnabled
  const webProtocol = editId.value !== null ? form.value.webProtocol : template.webProtocol
  selectedTemplate.value = template.key
  adjustedLocalPortFrom.value = localPort !== template.localPort ? template.localPort : null
  form.value = {
    description: t(`forwardingsPage.templates.${template.key}.description`, { host: modalHostName.value || `#${modalHostId.value}` }),
    bindAddress,
    webEnabled,
    webProtocol,
    localPort,
    remoteHost: template.remoteHost,
    remotePort: template.remotePort,
    autoStart,
  }
}

const { testingTarget, targetTestResult, testTarget } = useTunnelTarget(
  () => [showModal.value, editId.value, modalHostId.value, form.value.remoteHost, form.value.remotePort],
  () => ({ ...form.value, hostId: modalHostId.value }),
  data => data.success ? message.success(t('forwardingsPage.test.successToast')) : message.warning(t('forwardingsPage.test.failedToast')),
  error => message.error(getErrorMessage(error, t('forwardingsPage.test.errorToast'))),
)

async function save(): Promise<void> {
  if (saving.value) return
  if (!portForwardingLicensed.value || !canManageForwardings.value) return
  saving.value = true
  try {
    const payload: CreatePortForwardingDto = {
      ...(form.value.description.trim() && { description: form.value.description.trim() }),
      bindAddress: form.value.bindAddress,
      webEnabled: form.value.webEnabled,
      webProtocol: form.value.webProtocol,
      localPort:  form.value.localPort,
      remoteHost: form.value.remoteHost.trim(),
      remotePort: form.value.remotePort,
      autoStart:  form.value.autoStart,
    }
    if (editId.value !== null) {
      await portForwardingService.update(modalHostId.value, editId.value, payload)
    } else {
      await portForwardingService.create(modalHostId.value, payload)
    }
    showModal.value = false
    await load()
    message.success(t('tunnels.templateSaved'))
  } catch (error: unknown) {
    message.error(getErrorMessage(error, t('tunnels.templateError')))
  } finally {
    saving.value = false
  }
}

const deleting = ref<PortForwardingWithHost | null>(null)
function forgetTunnel(id: string): void {
  activeTunnels.value = activeTunnels.value.filter(row => row.id !== id)
}
function removed(id: number): void {
  deleting.value = null
  forwardings.value = forwardings.value.filter(row => row.id !== id)
  void load()
}

async function openWebAccess(fw: PortForwardingWithHost): Promise<void> {
  if (!portForwardingLicensed.value) return
  try {
    const { data } = await webAccessService.createLink(fw.id)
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

function activeTunnelFor(fw: PortForwardingWithHost): TunnelInfo | null {
  return activeTunnels.value.find(tunnel => matchesForwarding(tunnel, fw)) ?? null
}

const otherActive = computed(() => {
  const mapped = new Set(forwardings.value.map(fw => activeTunnelFor(fw)?.id))
  return activeTunnels.value.filter(row => !mapped.has(row.id))
})
const editingActive = computed(() => forwardings.value.some(fw => fw.id === editId.value && activeTunnelFor(fw)))

async function openSshTunnel(fw: PortForwardingWithHost): Promise<void> {
  if (!portForwardingLicensed.value || openingTunnelId.value !== null || activeTunnelFor(fw)) return
  loadRequest++
  loading.value = false
  openingTunnelId.value = fw.id
  try {
    const { data } = await tunnelService.create({
      hostId: fw.hostId,
      portForwardingId: fw.id,
      bindAddress: fw.bindAddress,
      localPort: fw.localPort,
      remoteHost: fw.remoteHost,
      remotePort: fw.remotePort,
      ...(fw.description?.trim() && { description: fw.description.trim() }),
    })
    activeTunnels.value = activeTunnels.value.filter((tunnel) => tunnel.id !== data.id)
    activeTunnels.value.push(data)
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
    openingTunnelId.value = null
  }
}

async function closeSshTunnel(tunnel: TunnelInfo | null): Promise<void> {
  if (!tunnel || closingTunnelId.value !== null) return
  loadRequest++
  loading.value = false
  closingTunnelId.value = tunnel.id
  try {
    await tunnelService.close(tunnel.id)
    activeTunnels.value = activeTunnels.value.filter((item) => item.id !== tunnel.id)
    message.success(t('tunnels.closed'))
  } catch (error: unknown) {
    message.error(getErrorMessage(error, t('tunnels.closeError')))
  } finally {
    closingTunnelId.value = null
  }
}

async function copyLocalEndpoint(tunnel: TunnelInfo): Promise<void> {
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

async function copyLocalEndpointFor(fw: PortForwardingWithHost): Promise<void> {
  const tunnel = activeTunnelFor(fw)
  if (!tunnel) return
  await copyLocalEndpoint(tunnel)
}

function goToHost(hostId: number): void {
  void router.push({ name: 'hosts', query: { hostId: String(hostId) } })
}

function rowActions(): RowAction[] {
  return [{ key: 'edit', label: t('common.edit') }, { key: 'delete', label: t('common.delete'), danger: true }]
}
function runRowAction(key: string, fw: PortForwardingWithHost): void {
  if (key === 'edit') openEdit(fw)
  else if (key === 'delete') deleting.value = fw
}
function endpointHint(tunnel: TunnelInfo): string {
  return tunnel.usedPortFallback
    ? t('tunnels.activePortHintWithFallback', { assigned: tunnel.assignedLocalPort, requested: tunnel.requestedLocalPort })
    : t('tunnels.activePortHint', { port: tunnel.assignedLocalPort })
}
function preview(fw: { bindAddress?: '127.0.0.1' | '0.0.0.0'; localPort: number; remoteHost: string; remotePort: number }): string {
  return `${fw.bindAddress ?? '127.0.0.1'}:${fw.localPort} → ${fw.remoteHost}:${fw.remotePort}`
}
</script>

<template>
  <div>
    <div class="p-4 sm:p-6">
      <div class="max-w-7xl space-y-5">
        <PageHeader
          :title="$t('forwardingsPage.title')"
          :description="$t('forwardingsPage.subtitle')"
        >
          <template #help>
            <HelpButton :title="$t('forwardingsPage.help.title')">
              <TunnelHelp />
            </HelpButton>
          </template>
          <template #actions>
            <NButton
              v-if="portForwardingLicensed && canManageForwardings"
              type="primary"
              :disabled="loading || hostOptions.length === 0"
              @click="openCreateFromPage"
            >
              {{ $t('forwardingsPage.newAccess') }}
            </NButton>
          </template>
        </PageHeader>
        <LoadProblem
          v-if="loadError || tunnelPresence.unavailable.value"
          data-forwardings-load-error="true"
          :loaded-at="loadedAt"
          :loading="loading"
          @retry="load"
        />
        <NAlert
          v-if="!portForwardingLicensed"
          type="warning"
          :show-icon="true"
          style="border-radius: 12px;"
        >
          <template #header>
            {{ $t('forwardingsPage.license.title') }}
          </template>
          {{ $t('forwardingsPage.license.description') }}
        </NAlert>
        <div
          v-if="portForwardingLicensed && selectedHostFilterId !== null"
          class="flex items-center justify-between gap-3 rounded-lg bg-[var(--na-highlight)] px-4 py-3"
        >
          <div class="min-w-0">
            <div class="text-xs text-[var(--na-accent)]">
              {{ $t('forwardingsPage.filteredByHost') }}
            </div>
            <div class="mt-1 truncate text-sm text-[var(--na-text-strong)]">
              <span class="font-medium">{{ selectedHostFilterName || $t('forwardingsPage.selectedHostFallback', { id: selectedHostFilterId }) }}</span>
              <span class="ml-2 font-mono text-[var(--na-accent)]/70">#{{ selectedHostFilterId }}</span>
            </div>
          </div>
          <NButton
            size="small"
            quaternary
            @click="clearHostFilter"
          >
            {{ $t('forwardingsPage.clearHostFilter') }}
          </NButton>
        </div>

        <section
          v-if="portForwardingLicensed && otherActive.length"
          class="space-y-2"
        >
          <h2 class="font-semibold">
            {{ t('tunnels.otherActive') }}
          </h2>
          <div
            v-for="row in otherActive"
            :key="row.id"
            data-active-tunnel
            class="tunnel-row tunnel-row--alone"
          >
            <StatusLabel tone="success">
              {{ t('tunnels.stateOpen') }}
            </StatusLabel>
            <div class="tunnel-row__text">
              <strong>{{ row.hostName }}</strong>
              <span>{{ row.remoteHost }}:{{ row.remotePort }} · {{ tunnelRouteLabel(row.connectionMethod) }}</span>
            </div>
            <div class="tunnel-row__actions">
              <NButton
                size="small"
                :title="endpointHint(row)"
                @click="copyLocalEndpoint(row)"
              >
                {{ t('tunnelFlow.server') }} {{ tunnelEndpoint(row) }}
              </NButton>
              <TunnelLocalPublish
                :tunnel="row"
                @updated="updatePublication"
              />
              <NButton
                size="small"
                :loading="closingTunnelId === row.id"
                @click="closeSshTunnel(row)"
              >
                {{ t('forwardingsPage.closeLocal') }}
              </NButton>
            </div>
          </div>
        </section>

        <NInput
          v-if="portForwardingLicensed && (search || groups.length > 0)"
          v-model:value="search"
          :placeholder="$t('forwardingsPage.search')"
          :input-props="{ 'aria-label': $t('forwardingsPage.search') }"
          clearable
        />

        <NSpin
          v-if="loading && !loadedAt"
          class="flex justify-center py-12"
        />
        <EmptyState
          v-else-if="portForwardingLicensed && loadedAt && groups.length === 0"
          :title="search ? $t('forwardingsPage.noResults') : $t('forwardingsPage.empty')"
          :description="search ? $t('forwardingsPage.noResultsHint') : $t('forwardingsPage.emptyHint')"
        >
          <NButton
            v-if="search"
            @click="search = ''"
          >
            {{ $t('forwardingsPage.clearSearch') }}
          </NButton>
          <NButton
            v-else-if="canManageForwardings"
            :disabled="hostOptions.length === 0"
            @click="openCreateFromPage"
          >
            {{ $t('forwardingsPage.newAccess') }}
          </NButton>
        </EmptyState>
        <template v-else-if="portForwardingLicensed">
          <section
            v-for="group in groups"
            :key="group.hostId"
            class="tunnel-group"
            :aria-label="group.hostName"
          >
            <header>
              <div class="tunnel-group__host">
                <h2>{{ group.hostName }}</h2>
                <span class="font-mono">{{ group.hostIp }}</span>
                <span>{{ hostRouteLabel(group.items[0]?.hostConnectionMode) }}</span>
              </div>
              <div class="flex flex-wrap items-center gap-1">
                <NButton
                  size="small"
                  quaternary
                  @click="goToHost(group.hostId)"
                >
                  {{ $t('forwardingsPage.goToHost') }}
                </NButton>
                <NButton
                  v-if="canManageForwardings"
                  size="small"
                  quaternary
                  @click="openCreate(group.hostId, group.hostName)"
                >
                  {{ $t('forwardingsPage.addTunnel') }}
                </NButton>
              </div>
            </header>
            <div
              v-for="fw in group.items"
              :key="fw.id"
              class="tunnel-row"
              data-tunnel-row
            >
              <StatusLabel
                class="tunnel-row__state"
                :tone="activeTunnelFor(fw) ? 'success' : 'neutral'"
              >
                {{ activeTunnelFor(fw) ? $t('tunnels.stateOpen') : $t('tunnels.stateClosed') }}
              </StatusLabel>
              <div class="tunnel-row__text">
                <strong>{{ fw.description || `${fw.remoteHost}:${fw.remotePort}` }}</strong>
                <span class="font-mono">{{ preview(fw) }}</span>
                <span v-if="activeTunnelFor(fw)">{{ tunnelRouteLabel(activeTunnelFor(fw)!.connectionMethod) }}</span>
                <StatusLabel
                  v-if="fw.bindAddress === '0.0.0.0'"
                  tone="warning"
                  :title="$t('tunnels.bindAddressWarnPublic')"
                >
                  {{ $t('tunnels.exposed') }}
                </StatusLabel>
              </div>
              <label
                class="tunnel-row__auto"
                :title="$t('tunnels.autoStartHint')"
              >
                <NSwitch
                  :value="fw.autoStart"
                  size="small"
                  :loading="updatingAutoStart.has(fw.id)"
                  :disabled="updatingAutoStart.has(fw.id)"
                  :aria-label="$t('tunnels.autoStart')"
                  @update:value="toggleAutoStart(fw, $event)"
                />
                {{ $t('tunnels.autoStartOnRow') }}
              </label>
              <div class="tunnel-row__actions">
                <template v-if="activeTunnelFor(fw)">
                  <NButton
                    size="small"
                    :title="endpointHint(activeTunnelFor(fw)!)"
                    data-copy-endpoint
                    @click="copyLocalEndpointFor(fw)"
                  >
                    {{ t('tunnelFlow.server') }} {{ tunnelEndpoint(activeTunnelFor(fw)!) }}
                  </NButton>
                  <NButton
                    v-if="fw.webEnabled"
                    size="small"
                    @click="openWebAccess(fw)"
                  >
                    {{ $t('tunnels.openWeb') }}
                  </NButton>
                  <TunnelLocalPublish
                    :key="activeTunnelFor(fw)!.id"
                    :tunnel="activeTunnelFor(fw)!"
                    @updated="updatePublication"
                  />
                  <NButton
                    size="small"
                    :loading="closingTunnelId === activeTunnelFor(fw)?.id"
                    @click="closeSshTunnel(activeTunnelFor(fw))"
                  >
                    {{ $t('forwardingsPage.closeLocal') }}
                  </NButton>
                </template>
                <NButton
                  v-else
                  size="small"
                  :loading="openingTunnelId === fw.id"
                  @click="openSshTunnel(fw)"
                >
                  {{ $t('forwardingsPage.openLocal') }}
                </NButton>
                <RowMenu
                  v-if="canManageForwardings"
                  :name="fw.description || `${fw.remoteHost}:${fw.remotePort}`"
                  :actions="rowActions()"
                  @select="(key: string) => runRowAction(key, fw)"
                />
              </div>
            </div>
          </section>
        </template>
      </div>
    </div>

    <TunnelDeleteDialog
      v-if="deleting"
      :saved="deleting"
      :tunnels="activeTunnels"
      @cancel="deleting = null"
      @removed="removed"
      @closed="forgetTunnel"
    />
    <!-- ── Modal criar / editar ──────────────────────────────────────────────────── -->
    <NModal
      v-if="portForwardingLicensed"
      v-model:show="showModal"
      preset="card"
      style="max-width: 720px;"
      :title="editId !== null ? $t('forwardingsPage.editTitle') : $t('forwardingsPage.createTitle')"
    >
      <div class="space-y-4">
        <NAlert
          v-if="editingActive"
          type="warning"
        >
          {{ t('tunnelFlow.editActive') }}
        </NAlert>
        <div
          v-if="editId !== null"
          class="rounded border border-[var(--na-border)] bg-[var(--na-surface-soft)] px-3 py-2 text-xs"
        >
          <div class="text-[var(--na-text-muted)]">
            {{ $t('forwardingsPage.selectedHost') }}
          </div>
          <div class="mt-1 text-[var(--na-text)]">
            <span class="font-medium">{{ modalHostName || $t('forwardingsPage.selectedHostFallback', { id: modalHostId }) }}</span>
            <span class="ml-2 font-mono text-[var(--na-text-muted)]">#{{ modalHostId }}</span>
          </div>
        </div>
        <section
          v-else
          class="rounded border border-[var(--na-border)] bg-[var(--na-surface-soft)] p-3"
        >
          <p class="text-xs font-semibold text-[var(--na-text)]">
            {{ $t('forwardingsPage.chooseHostTitle') }}
          </p>
          <p class="mt-1 text-xs text-[var(--na-text-muted)]">
            {{ $t('forwardingsPage.chooseHostHint') }}
          </p>
          <NSelect
            class="mt-3"
            :value="modalHostId || null"
            :options="hostOptions"
            filterable
            clearable
            :placeholder="$t('forwardingsPage.hostPlaceholder')"
            @update:value="(value) => updateModalHost(Number(value) || null)"
          />
        </section>

        <section class="rounded border border-[var(--na-border)] p-3">
          <div class="flex items-start gap-3">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--na-highlight)] text-xs font-semibold text-[var(--na-text-strong)]">1</span>
            <div class="min-w-0 flex-1">
              <p class="text-xs font-semibold text-[var(--na-text-strong)]">
                {{ $t('forwardingsPage.templateTitle') }}
              </p>
              <p class="mt-1 text-xs text-[var(--na-text-muted)]">
                {{ $t('forwardingsPage.templateHint') }}
              </p>
              <NSelect
                v-model:value="selectedTemplate"
                class="mt-3"
                :options="templateOptions"
                @update:value="(value) => applyTemplate(String(value))"
              />
            </div>
          </div>
        </section>

        <div class="grid gap-4 md:grid-cols-2">
          <section class="rounded border border-[var(--na-border)] bg-[var(--na-surface-soft)] p-3">
            <div class="mb-3 flex items-start gap-3">
              <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--na-highlight)] text-xs font-semibold text-[var(--na-text)]">2</span>
              <div>
                <p class="text-xs font-semibold text-[var(--na-text)]">
                  {{ $t('forwardingsPage.destinationTitle') }}
                </p>
                <p class="mt-1 text-xs text-[var(--na-text-muted)]">
                  {{ $t('forwardingsPage.destinationHint') }}
                </p>
              </div>
            </div>
            <div class="space-y-3">
              <div>
                <p class="text-xs text-[var(--na-text-muted)] mb-1">
                  {{ $t('tunnels.remoteHost') }}
                </p>
                <NInput
                  v-model:value="form.remoteHost"
                  :placeholder="$t('tunnels.remoteHostPlaceholder')"
                />
              </div>
              <div>
                <p class="text-xs text-[var(--na-text-muted)] mb-1">
                  {{ $t('tunnels.remotePort') }}
                </p>
                <NInput
                  :value="String(form.remotePort)"
                  :placeholder="$t('tunnels.remotePortPlaceholder')"
                  @update:value="v => form.remotePort = Number(v)"
                />
              </div>
            </div>
          </section>

          <section class="rounded border border-[var(--na-border)] bg-[var(--na-surface-soft)] p-3">
            <div class="mb-3 flex items-start gap-3">
              <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--na-highlight)] text-xs font-semibold text-[var(--na-text)]">3</span>
              <div>
                <p class="text-xs font-semibold text-[var(--na-text)]">
                  {{ $t('forwardingsPage.sshTunnelTitle') }}
                </p>
                <p class="mt-1 text-xs text-[var(--na-text-muted)]">
                  {{ $t('forwardingsPage.sshTunnelHint') }}
                </p>
              </div>
            </div>
            <div class="space-y-3">
              <div>
                <p class="text-xs text-[var(--na-text-muted)] mb-1">
                  {{ $t('tunnels.localPort') }}
                </p>
                <NInput
                  :value="String(form.localPort)"
                  :placeholder="$t('tunnels.localPortPlaceholder')"
                  @update:value="updateLocalPort"
                />
                <p
                  v-if="localPortConflict"
                  class="mt-1 text-xs text-red-300"
                >
                  {{ $t('forwardingsPage.localPortConflict', { port: form.localPort }) }}
                </p>
                <p
                  v-else-if="adjustedLocalPortFrom !== null"
                  class="mt-1 text-xs text-[var(--na-accent)]"
                >
                  {{ $t('forwardingsPage.localPortAdjusted', { from: adjustedLocalPortFrom, to: form.localPort }) }}
                </p>
              </div>
              <div>
                <p class="text-xs text-[var(--na-text-muted)] mb-1">
                  {{ $t('tunnels.description') }} ({{ $t('snippetsPage.optional') }})
                </p>
                <NInput
                  v-model:value="form.description"
                  :placeholder="$t('tunnels.descriptionHint')"
                />
              </div>
            </div>
          </section>
        </div>

        <section class="rounded border border-[var(--na-border)] bg-[var(--na-surface-soft)] p-3 space-y-3">
          <div>
            <p class="text-xs font-semibold text-[var(--na-text)]">
              {{ $t('forwardingsPage.behaviorTitle') }}
            </p>
            <p class="mt-1 text-xs text-[var(--na-text-muted)]">
              {{ $t('forwardingsPage.behaviorHint') }}
            </p>
          </div>
          <div class="flex items-center justify-between gap-3">
            <div>
              <div class="text-xs text-[var(--na-text)]">
                {{ $t('tunnels.autoStart') }}
              </div>
              <div class="text-xs text-[var(--na-text-muted)]">
                {{ $t('tunnels.autoStartHint') }}
              </div>
            </div>
            <NSwitch
              v-model:value="form.autoStart"
              size="small"
              :aria-label="$t('tunnels.autoStart')"
            />
          </div>
          <div class="flex items-center justify-between gap-3">
            <div>
              <div class="text-xs text-[var(--na-text)]">
                {{ $t('tunnels.webEnabled') }}
              </div>
              <div class="text-xs text-[var(--na-text-muted)]">
                {{ $t('tunnels.webEnabledHint') }}
              </div>
            </div>
            <NSwitch
              v-model:value="form.webEnabled"
              size="small"
              :aria-label="$t('tunnels.webEnabled')"
            />
          </div>
          <div
            v-if="form.webEnabled"
            class="grid grid-cols-2 gap-3"
          >
            <div>
              <p class="text-xs text-[var(--na-text-muted)] mb-1">
                {{ $t('tunnels.webProtocol') }}
              </p>
              <select
                v-model="form.webProtocol"
                :aria-label="$t('tunnels.webProtocol')"
                class="w-full rounded border border-[var(--na-border)] bg-[var(--na-surface-soft)] px-3 py-2 text-sm text-[var(--na-text)]"
              >
                <option value="http">
                  HTTP
                </option>
                <option value="https">
                  HTTPS
                </option>
              </select>
            </div>
          </div>
          <p
            v-if="form.webEnabled"
            class="text-xs text-[var(--na-text-muted)]"
          >
            {{ $t('tunnels.webEnabledNote') }}
          </p>
        </section>

        <div class="rounded border border-[var(--na-border)] bg-[var(--na-surface-soft)] p-3">
          <button
            type="button"
            class="flex w-full items-center justify-between text-left"
            @click="showAdvancedOptions = !showAdvancedOptions"
          >
            <span class="text-xs font-medium text-[var(--na-text)]">{{ $t('tunnels.advancedTitle') }}</span>
            <span class="text-xs text-[var(--na-text-muted)]">{{ showAdvancedOptions ? '−' : '+' }}</span>
          </button>
          <div
            v-if="showAdvancedOptions"
            class="mt-3"
          >
            <p class="text-xs text-[var(--na-text-muted)] mb-1">
              {{ $t('tunnels.bindAddress') }}
            </p>
            <select
              v-model="form.bindAddress"
              :aria-label="$t('tunnels.bindAddress')"
              class="w-full rounded border border-[var(--na-border)] bg-[var(--na-surface-soft)] px-3 py-2 text-sm text-[var(--na-text)]"
            >
              <option
                v-for="option in bindAddressOptions"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
            <p class="mt-2 text-xs text-[var(--na-text-muted)]">
              {{ form.bindAddress === '0.0.0.0' ? $t('tunnels.bindAddressWarnPublic') : $t('tunnels.bindAddressWarnLocal') }}
            </p>
          </div>
        </div>
        <!-- Preview em tempo real -->
        <div
          v-if="form.localPort && form.remoteHost && form.remotePort"
          class="rounded border border-[var(--na-border)] bg-[var(--na-highlight)] p-3"
        >
          <div class="text-xs font-semibold text-[var(--na-text-strong)]">
            {{ $t('forwardingsPage.summaryTitle') }}
          </div>
          <div class="mt-2 text-sm text-[var(--na-text-strong)]">
            {{ $t('forwardingsPage.summaryText', {
              service: selectedTemplateLabel,
              local: `${form.bindAddress}:${form.localPort}`,
              remote: `${form.remoteHost}:${form.remotePort}`,
              host: modalHostName || $t('forwardingsPage.selectedHostFallback', { id: modalHostId }),
            }) }}
          </div>
          <div class="mt-2 font-mono text-xs text-[var(--na-text-strong)]">
            {{ preview(form) }}
          </div>
        </div>
        <NAlert
          v-if="targetTestResult"
          :type="targetTestResult.success ? 'success' : 'warning'"
          :show-icon="true"
        >
          <template #header>
            {{ targetTestResult.success ? $t('forwardingsPage.test.successTitle') : $t('forwardingsPage.test.failedTitle') }}
          </template>
          <span>{{ targetTestResult.message }}</span>
          <span v-if="targetTestResult.latencyMs !== null">
            · {{ targetTestResult.latencyMs }}ms
          </span>
          <span>
            · {{ tunnelRouteLabel(targetTestResult.connectionMethod) }}
          </span>
        </NAlert>
        <div class="flex justify-end gap-2 pt-2">
          <NButton
            secondary
            :loading="testingTarget"
            :disabled="!canSave"
            @click="testTarget"
          >
            {{ $t('forwardingsPage.test.action') }}
          </NButton>
          <NButton @click="showModal = false">
            {{ $t('common.cancel') }}
          </NButton>
          <NButton
            type="primary"
            :loading="saving"
            :disabled="!canSave"
            @click="save"
          >
            {{ $t('common.save') }}
          </NButton>
        </div>
      </div>
    </NModal>
  </div>
</template>

<style scoped>
.tunnel-group { border: 1px solid var(--na-border); border-radius: 10px; background: var(--na-surface); }
.tunnel-group > header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; padding: 10px 16px; }
.tunnel-group__host { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; min-width: 0; color: var(--na-text-muted); font-size: 12px; }
.tunnel-group__host h2 { margin: 0; color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.tunnel-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; padding: 12px 16px; border-top: 1px solid var(--na-border); font-size: 13px; }
.tunnel-row--alone { border: 1px solid var(--na-border); border-radius: 10px; background: var(--na-surface); }
.tunnel-row__state { flex: 0 0 76px; }
.tunnel-row__text { display: flex; flex: 1 1 220px; flex-direction: column; gap: 2px; min-width: 0; color: var(--na-text-muted); font-size: 12px; overflow-wrap: anywhere; }
.tunnel-row__text strong { color: var(--na-text-strong); font-size: 14px; font-weight: 500; }
.tunnel-row__auto { display: inline-flex; align-items: center; gap: 8px; color: var(--na-text-muted); font-size: 12px; cursor: pointer; }
.tunnel-row__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
</style>
