<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NModal, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { portForwardingService, type PortForwarding } from '@/services/portForwarding.service'
import { tunnelService } from '@/services/tunnel.service'
import { matchesForwarding } from '@/services/tunnel-display'
import type { ActiveTunnel } from '@/composables/useTerminal'

const props = defineProps<{ saved: PortForwarding; tunnels: ActiveTunnel[] }>()
const emit = defineEmits<{ cancel: []; removed: [id: number]; closed: [id: string] }>()
const { t } = useI18n()
const message = useMessage()
const busy = ref(false)
const matching = computed(() => props.tunnels.filter(row => matchesForwarding(row, props.saved)))
async function remove(close: boolean): Promise<void> {
  if (busy.value) return
  busy.value = true
  const { hostId, id } = props.saved
  try {
    if (close) {
      for (const tunnel of matching.value) {
        await tunnelService.close(tunnel.id)
        emit('closed', tunnel.id)
      }
    }
    await portForwardingService.remove(hostId, id)
    emit('removed', id)
    message.success(t('tunnels.templateRemoved'))
  } catch {
    message.error(t('tunnelFlow.removeFailed'))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <NModal
    show
    preset="card"
    style="width: min(92vw, 460px)"
    :title="t('forwardingsPage.deleteConfirm', { port: saved.localPort })"
    :closable="!busy"
    :mask-closable="!busy"
    :close-on-esc="!busy"
    @update:show="visible => !visible && emit('cancel')"
  >
    <p>{{ t(matching.length ? 'tunnelFlow.deleteActive' : 'tunnelFlow.deleteSaved', { count: matching.length }) }}</p>
    <div class="mt-4 flex flex-wrap justify-end gap-2">
      <NButton
        :disabled="busy"
        @click="emit('cancel')"
      >
        {{ t('common.cancel') }}
      </NButton>
      <NButton
        :disabled="busy"
        @click="remove(false)"
      >
        {{ t(matching.length ? 'tunnelFlow.keep' : 'common.delete') }}
      </NButton>
      <NButton
        v-if="matching.length"
        type="error"
        :disabled="busy"
        @click="remove(true)"
      >
        {{ t('tunnelFlow.deleteClose') }}
      </NButton>
    </div>
  </NModal>
</template>
