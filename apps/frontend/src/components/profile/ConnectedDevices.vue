<script setup lang="ts">
/**
 * NA-0226 — the signed-in user's devices (browsers recognised at login) and live login sessions.
 * Disconnect a device (its sessions end and the terminals they opened close), disconnect every other device
 * (this one stays signed in), rename or forget a device (its next login counts as new and raises an alert).
 */
import { computed, onMounted, ref } from 'vue'
import { NAlert, NButton, NEmpty, NInput, NSpin, NTag, NTooltip, useDialog, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { connectedDevicesService, deviceLabel, type ConnectedDevice, type DeviceSession, type MyDevices } from '@/services/connected-devices.service'
import { describeUserAgent } from '@/utils/user-agent'

const { t, d } = useI18n()
const dialog = useDialog(), message = useMessage()
const data = ref<MyDevices | null>(null), loading = ref(false), failed = ref(false), busy = ref('')
const editing = ref<number | null>(null), editLabel = ref('')

const devices = computed(() => data.value?.devices ?? [])
const otherSessions = computed(() => data.value?.otherSessions ?? [])
const hasOthers = computed(() => devices.value.some(device => !device.current && device.sessions.length > 0)
  || otherSessions.value.some(session => !session.current))

async function load(): Promise<void> {
  loading.value = true; failed.value = false
  try { data.value = await connectedDevicesService.mine() } catch { failed.value = true; data.value = null } finally { loading.value = false }
}
const when = (at: string | number): string => d(new Date(at), 'short')
const name = (device: Pick<ConnectedDevice, 'label' | 'browser' | 'os'>): string => deviceLabel(device, t('profile.devices.unknownBrowser'))

async function run(key: string, action: () => Promise<unknown>, success: string): Promise<void> {
  busy.value = key
  try { await action(); message.success(success) } catch { message.error(t('profile.devices.error')) } finally { busy.value = ''; await load() }
}
function confirm(title: string, content: string, positiveText: string, action: () => void): void {
  dialog.warning({ title, content, positiveText, negativeText: t('common.cancel'), positiveButtonProps: { type: 'error' }, onPositiveClick: action })
}

function disconnectDevice(device: ConnectedDevice & { sessions: DeviceSession[] }): void {
  confirm(t('profile.devices.disconnectTitle'), t('profile.devices.disconnectConfirm', { name: name(device) }), t('profile.devices.disconnect'),
    () => { void run(`disconnect-${device.id}`, async () => { for (const session of device.sessions) await connectedDevicesService.revokeSession(session.ref) }, t('profile.devices.disconnected')) })
}
function disconnectSession(session: DeviceSession): void {
  confirm(t('profile.devices.disconnectTitle'), t('profile.devices.disconnectSessionConfirm', { ip: session.lastIp ?? session.ip ?? '—' }), t('profile.devices.disconnect'),
    () => { void run(`session-${session.ref}`, () => connectedDevicesService.revokeSession(session.ref), t('profile.devices.disconnected')) })
}
function disconnectOthers(): void {
  confirm(t('profile.devices.othersTitle'), t('profile.devices.othersConfirm'), t('profile.devices.disconnectOthers'),
    () => { void run('others', () => connectedDevicesService.revokeOthers(), t('profile.devices.othersDone')) })
}
function forget(device: ConnectedDevice): void {
  confirm(t('profile.devices.forgetTitle'), t('profile.devices.forgetConfirm', { name: name(device) }), t('profile.devices.forget'),
    () => { void run(`forget-${device.id}`, () => connectedDevicesService.forget(device.id), t('profile.devices.forgotten')) })
}
function startRename(device: ConnectedDevice): void { editing.value = device.id; editLabel.value = device.label ?? '' }
async function saveRename(device: ConnectedDevice): Promise<void> {
  const label = editLabel.value.trim().slice(0, 60) || null
  editing.value = null
  await run(`rename-${device.id}`, () => connectedDevicesService.rename(device.id, label), t('profile.devices.renamed'))
}

onMounted(() => { void load() })
defineExpose({ load, disconnectDevice, disconnectSession, disconnectOthers, forget, startRename, saveRename, editLabel })
</script>

<template>
  <div data-testid="connected-devices">
    <div class="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <p class="max-w-xl text-sm text-gray-400">
        {{ t('profile.devices.description') }}
      </p>
      <NButton
        secondary
        type="error"
        :disabled="!hasOthers || busy !== ''"
        :loading="busy === 'others'"
        data-testid="connected-devices-revoke-others"
        @click="disconnectOthers"
      >
        {{ t('profile.devices.disconnectOthers') }}
      </NButton>
    </div>
    <NAlert
      v-if="failed"
      type="error"
      class="mb-3"
    >
      {{ t('profile.devices.loadError') }}
    </NAlert>
    <NSpin :show="loading">
      <NEmpty
        v-if="!loading && !failed && !devices.length && !otherSessions.length"
        :description="t('profile.devices.empty')"
      />
      <ul
        v-else
        class="flex flex-col gap-2"
      >
        <li
          v-for="device in devices"
          :key="device.id"
          class="connected-device rounded-lg border px-4 py-3"
          :data-testid="`connected-device-${device.id}`"
        >
          <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0">
              <div
                v-if="editing === device.id"
                class="flex flex-wrap items-center gap-2"
              >
                <NInput
                  v-model:value="editLabel"
                  size="small"
                  :maxlength="60"
                  :placeholder="t('profile.devices.renamePlaceholder')"
                  style="max-width: 260px"
                  data-testid="connected-device-rename-input"
                  @keyup.enter="saveRename(device)"
                />
                <NButton
                  size="small"
                  type="primary"
                  data-testid="connected-device-rename-save"
                  @click="saveRename(device)"
                >
                  {{ t('common.save') }}
                </NButton>
                <NButton
                  size="small"
                  quaternary
                  @click="editing = null"
                >
                  {{ t('common.cancel') }}
                </NButton>
              </div>
              <div
                v-else
                class="flex flex-wrap items-center gap-2"
              >
                <span class="font-semibold connected-device__name">{{ name(device) }}</span>
                <NTag
                  v-if="device.current"
                  size="small"
                  type="info"
                >
                  {{ t('profile.devices.current') }}
                </NTag>
                <NTag
                  v-if="device.sessions.length"
                  size="small"
                  type="success"
                >
                  {{ t('profile.devices.activeSessions', { count: device.sessions.length }, device.sessions.length) }}
                </NTag>
                <NTag
                  v-else
                  size="small"
                >
                  {{ t('profile.devices.noSession') }}
                </NTag>
              </div>
              <div class="mt-1 text-xs text-gray-400">
                {{ t('profile.devices.lastUse', { when: when(device.lastSeenAt), ip: device.lastIp ?? '—', method: device.lastAuthMethod ?? '—' }) }}
              </div>
              <div class="text-xs text-gray-500">
                {{ t('profile.devices.firstSeen', { when: when(device.firstSeenAt), count: device.loginCount }) }}
              </div>
            </div>
            <div
              v-if="editing !== device.id"
              class="flex flex-wrap gap-2 sm:justify-end"
            >
              <NButton
                size="tiny"
                secondary
                :disabled="busy !== ''"
                :data-testid="`connected-device-rename-${device.id}`"
                @click="startRename(device)"
              >
                {{ t('profile.devices.rename') }}
              </NButton>
              <NButton
                v-if="!device.current && device.sessions.length"
                size="tiny"
                type="error"
                secondary
                :loading="busy === `disconnect-${device.id}`"
                :disabled="busy !== ''"
                :data-testid="`connected-device-disconnect-${device.id}`"
                @click="disconnectDevice(device)"
              >
                {{ t('profile.devices.disconnect') }}
              </NButton>
              <NButton
                v-if="!device.current"
                size="tiny"
                type="error"
                quaternary
                :loading="busy === `forget-${device.id}`"
                :disabled="busy !== ''"
                :data-testid="`connected-device-forget-${device.id}`"
                @click="forget(device)"
              >
                {{ t('profile.devices.forget') }}
              </NButton>
            </div>
          </div>
        </li>
        <li
          v-for="session in otherSessions"
          :key="session.ref"
          class="connected-device rounded-lg border px-4 py-3"
          :data-testid="`connected-session-${session.ref}`"
        >
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <NTooltip>
                  <template #trigger>
                    <span class="font-semibold connected-device__name">{{ describeUserAgent(session.userAgent) }}</span>
                  </template>
                  {{ session.userAgent ?? '—' }}
                </NTooltip>
                <NTag
                  v-if="session.current"
                  size="small"
                  type="info"
                >
                  {{ t('profile.devices.current') }}
                </NTag>
                <NTag size="small">
                  {{ t('profile.devices.unrecognized') }}
                </NTag>
              </div>
              <div class="mt-1 text-xs text-gray-400">
                {{ t('profile.devices.lastUse', { when: when(session.lastSeenAt), ip: session.lastIp ?? session.ip ?? '—', method: session.authMethod }) }}
              </div>
            </div>
            <NButton
              v-if="!session.current"
              size="tiny"
              type="error"
              secondary
              :loading="busy === `session-${session.ref}`"
              :disabled="busy !== ''"
              :data-testid="`connected-session-disconnect-${session.ref}`"
              @click="disconnectSession(session)"
            >
              {{ t('profile.devices.disconnect') }}
            </NButton>
          </div>
        </li>
      </ul>
    </NSpin>
  </div>
</template>

<style scoped>
.connected-device {
  border-color: var(--na-border-strong, rgba(128, 128, 128, 0.25));
  background: var(--na-surface-soft, transparent);
}
.connected-device__name {
  color: var(--na-text-strong, inherit);
  overflow-wrap: anywhere;
}
</style>
