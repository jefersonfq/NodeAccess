<script setup lang="ts">
/**
 * NA-0226 — "new sign-in on another device" notice. Floating (never changes the page height) and hidden on
 * terminal/graphical/shared-session pages so the terminal area is untouched. "It was me" acknowledges it;
 * "It wasn't me" forgets that device (ending its sessions and terminals) and opens the profile.
 */
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { connectedDevicesService, deviceLabel, type ConnectedDevice } from '@/services/connected-devices.service'

const HIDDEN_ROUTES = new Set(['terminal', 'terminal-popout', 'graphical-session', 'shared-session-entry', 'shared-session-view', 'files'])
const { t, d } = useI18n()
const route = useRoute(), router = useRouter()
const alerts = ref<ConnectedDevice[]>([]), busy = ref(false), dismissed = ref(false)
const alert = computed(() => alerts.value[0] ?? null)
const visible = computed(() => !dismissed.value && alert.value !== null && !HIDDEN_ROUTES.has(String(route.name ?? '')))

async function load(): Promise<void> {
  try { alerts.value = await connectedDevicesService.alerts() } catch { alerts.value = [] }
}
async function itWasMe(): Promise<void> {
  if (!alert.value || busy.value) return
  busy.value = true
  try { await connectedDevicesService.acknowledge(alert.value.id); alerts.value = alerts.value.slice(1) } catch { dismissed.value = true } finally { busy.value = false }
}
async function itWasNotMe(): Promise<void> {
  if (!alert.value || busy.value) return
  busy.value = true
  try { await connectedDevicesService.forget(alert.value.id) } catch { /* the profile still lets the user act */ } finally {
    busy.value = false; alerts.value = []
    await router.push({ name: 'profile' })
  }
}
onMounted(() => { void load() })
defineExpose({ load, itWasMe, itWasNotMe, visible })
</script>

<template>
  <div
    v-if="visible && alert"
    class="new-device-alert"
    role="alertdialog"
    aria-labelledby="new-device-alert-title"
    data-testid="new-device-alert"
  >
    <div
      id="new-device-alert-title"
      class="font-semibold new-device-alert__title"
    >
      {{ t('profile.devices.alertTitle') }}
    </div>
    <p class="mt-1 text-sm new-device-alert__text">
      {{ t('profile.devices.alertText', { name: deviceLabel(alert, t('profile.devices.unknownBrowser')), ip: alert.firstIp ?? '—', when: d(new Date(alert.firstSeenAt), 'short') }) }}
    </p>
    <div class="mt-3 flex flex-wrap justify-end gap-2">
      <NButton
        size="small"
        quaternary
        :disabled="busy"
        data-testid="new-device-alert-dismiss"
        @click="dismissed = true"
      >
        {{ t('profile.devices.alertLater') }}
      </NButton>
      <NButton
        size="small"
        type="error"
        secondary
        :disabled="busy"
        data-testid="new-device-alert-not-me"
        @click="itWasNotMe"
      >
        {{ t('profile.devices.alertNotMe') }}
      </NButton>
      <NButton
        size="small"
        type="primary"
        :loading="busy"
        data-testid="new-device-alert-me"
        @click="itWasMe"
      >
        {{ t('profile.devices.alertMe') }}
      </NButton>
    </div>
  </div>
</template>

<style scoped>
.new-device-alert {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 1900;
  width: min(380px, calc(100vw - 32px));
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--na-border-strong, rgba(128, 128, 128, 0.3));
  background: var(--na-surface-raised, #1f2937);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}
.new-device-alert__title { color: var(--na-text-strong, inherit); }
.new-device-alert__text { color: var(--na-text-muted, inherit); }
</style>
