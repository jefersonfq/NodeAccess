<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { NAlert, NButton, NInput, NModal, NProgress, NSelect } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { hostService } from '@/services/host.service'
import { getSftpErrorMessage, sftpService } from '@/services/sftp.service'
import { checkTransfer, transferRemoteFile, type RemoteFile, type TransferDestination } from '@/services/sftp-transfer'
import { useAuthStore } from '@/stores/auth'
import type { HostPublic } from '@nodeaccess/shared'

const props = defineProps<{ source: RemoteFile; destination?: TransferDestination }>()
const emit = defineEmits<{ close: []; complete: [] }>()
const i18n = useI18n()
const { t } = i18n
const auth = useAuthStore()
const selected = ref<number | null>(props.destination?.hostId ?? null)
const directory = ref(props.destination?.directory ?? '/')
const search = ref('')
const hosts = ref<HostPublic[]>([])
const sourceName = ref(props.source.name)
const folders = ref<string[]>([])
const busy = ref(false)
const error = ref('')
const checked = ref(false)
const result = ref('')
const phase = ref('')
const progress = ref(0)
let alive = true
let version = 0
const options = computed(() => hosts.value.map(host => ({ value: host.id, label: host.name + ' · ' + host.ip })))
const destination = (): TransferDestination => ({ hostId: selected.value!, directory: directory.value, sessionId: selected.value === props.destination?.hostId ? props.destination.sessionId : undefined })
const active = (): boolean => alive && props.source.scope === String(auth.user?.tenantId ?? '') + ':' + String(auth.user?.id ?? '')
async function describe(e: unknown): Promise<string> {
  const key = 'sftpTransfer.errors.' + (e instanceof Error ? e.message : '')
  return i18n.te(key) ? t(key) : getSftpErrorMessage(e, t('sftpTransfer.failed'))
}
watch([selected, directory], () => { version++; checked.value = false; folders.value = []; error.value = ''; result.value = '' })
async function findHosts(): Promise<void> {
  busy.value = true
  try {
    const { data } = await hostService.list({ search: search.value.trim() || undefined, page: 1, limit: 20, accessProtocol: 'ssh' })
    if (alive) hosts.value = data.data
  } catch (e) { if (alive) error.value = await describe(e) }
  finally { if (alive) busy.value = false }
}
async function browse(): Promise<void> {
  if (!selected.value) return
  const current = version
  busy.value = true; checked.value = false; error.value = ''
  try {
    const { data } = await sftpService.list(selected.value, directory.value)
    if (!active() || current !== version) return
    folders.value = data.entries.filter(entry => entry.type === 'directory').map(entry => entry.path)
    await checkTransfer(props.source, destination())
    if (active() && current === version) checked.value = true
  } catch (e) { if (alive && current === version) error.value = await describe(e) }
  finally { if (alive) busy.value = false }
}
function up(): void {
  let end = directory.value.length
  while (end > 0 && directory.value[end - 1] === '/') end--
  const path = directory.value.slice(0, end)
  directory.value = path.slice(0, path.lastIndexOf('/')) || '/'
}
async function send(): Promise<void> {
  if (!checked.value || !selected.value || !active()) return
  const target = destination()
  busy.value = true; error.value = ''; result.value = ''
  try {
    let warning = ''
    const path = await transferRemoteFile(props.source, target, active, value => { phase.value = value; progress.value = 0 }, percent => { if (alive) progress.value = percent }, value => { warning = value })
    if (active()) { result.value = t('sftpTransfer.done', { path }) + (warning ? ` ${warning}` : ''); emit('complete') }
  } catch (e) { if (alive) error.value = await describe(e) }
  finally { if (alive) { busy.value = false; checked.value = false; phase.value = '' } }
}
onMounted(async () => {
  await findHosts()
  try {
    const { data } = await hostService.listVisibleByIds([props.source.hostId, ...(selected.value ? [selected.value] : [])])
    if (!alive) return
    sourceName.value = data.find(host => host.id === props.source.hostId)?.name ?? props.source.name
    hosts.value = [...new Map([...hosts.value, ...data].map(host => [host.id, host])).values()]
  } catch { /* Selection remains usable; API access is checked before transfer. */ }
})
onUnmounted(() => { alive = false; version++ })
</script>

<template>
  <NModal
    data-sftp-transfer-modal
    :show="true"
    preset="card"
    :title="t('sftpTransfer.title')"
    style="width: min(640px, 95vw)"
    :mask-closable="false"
    :close-on-esc="!busy"
    :closable="!busy"
    @close="emit('close')"
  >
    <p class="mb-2 break-all">
      {{ t('sftpTransfer.source') }}: {{ sourceName }} — {{ source.path }}
    </p>
    <p class="mb-4 text-sm">
      {{ t('sftpTransfer.hint') }}
    </p>
    <form
      class="flex gap-2 mb-2"
      @submit.prevent="findHosts"
    >
      <NInput
        v-model:value="search"
        :disabled="busy"
        :placeholder="t('sftpTransfer.search')"
        :input-props="{ 'aria-label': t('sftpTransfer.search') }"
      />
      <NButton
        attr-type="submit"
        :disabled="busy"
      >
        {{ t('sftpTransfer.search') }}
      </NButton>
    </form>
    <label for="transfer-host">{{ t('sftpTransfer.host') }}</label>
    <NSelect
      v-model:value="selected"
      :options="options"
      :disabled="busy"
      :input-props="{ id: 'transfer-host' }"
      class="mb-3"
    />
    <label for="transfer-directory">{{ t('sftpTransfer.folder') }}</label>
    <NInput
      v-model:value="directory"
      :disabled="busy"
      :input-props="{ id: 'transfer-directory' }"
    />
    <div class="flex gap-2 my-2">
      <NButton
        :disabled="busy || directory === '/'"
        @click="up"
      >
        {{ t('sftpTransfer.up') }}
      </NButton>
      <NButton
        :disabled="busy || !selected"
        @click="browse"
      >
        {{ t('sftpTransfer.test') }}
      </NButton>
    </div>
    <div class="max-h-40 overflow-auto">
      <NButton
        v-for="folder in folders"
        :key="folder"
        text
        :disabled="busy"
        class="block my-1"
        @click="directory = folder"
      >
        {{ folder }}
      </NButton>
    </div>
    <NAlert
      v-if="checked"
      type="info"
      class="my-3"
    >
      {{ t('sftpTransfer.checked') }}
    </NAlert>
    <NAlert
      v-if="error"
      type="error"
      class="my-3"
    >
      {{ error }}
    </NAlert>
    <NAlert
      v-if="result"
      type="success"
      class="my-3"
    >
      {{ result }}
    </NAlert>
    <div
      v-if="phase"
      role="status"
      class="my-3"
    >
      {{ t('sftpTransfer.' + phase) }}
      <NProgress
        type="line"
        :percentage="progress"
      />
    </div>
    <div class="flex justify-end gap-2 mt-4">
      <NButton
        :disabled="busy"
        @click="emit('close')"
      >
        {{ t('sftpTransfer.close') }}
      </NButton>
      <NButton
        type="primary"
        :disabled="busy || !checked"
        @click="send"
      >
        {{ t('sftpTransfer.send') }}
      </NButton>
    </div>
  </NModal>
</template>
