<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { NButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import FileManager from '@/components/FileManager.vue'
import { hostService } from '@/services/host.service'
import { resetTerminalLayout } from '@/services/terminal-layout.service'
import { useTerminalStore } from '@/stores/terminals'

const { t }     = useI18n()
const router    = useRouter()
const route     = useRoute()
const termStore = useTerminalStore()

const hostId = computed(() => Number(route.params.hostId))

// The open terminal tab knows the name; otherwise ask for this one host. The number is the last resort.
const loadedName = ref('')
const hostName = computed(() => termStore.tabs.find(t => t.hostId === hostId.value)?.hostName
  ?? (loadedName.value || t('fileManager.hostFallback', { id: hostId.value })))
watch(hostId, async (id) => {
  loadedName.value = ''
  if (termStore.tabs.some(tab => tab.hostId === id)) return
  const found = await hostService.listVisibleByIds([id]).then(({ data }) => data.find(host => host.id === id), () => undefined)
  if (hostId.value === id) loadedName.value = found?.name ?? ''
}, { immediate: true })

const sessionId = computed(() => {
  const tab = termStore.tabs.find(t => t.hostId === hostId.value)
  return tab?.sessionId ?? null
})

// Return to terminal if a session exists, otherwise go to hosts
function goBack(): void {
  if (termStore.tabs.length > 0) {
    resetTerminalLayout()
    void router.push({ name: 'terminal' })
  } else {
    void router.push({ name: 'hosts' })
  }
}
</script>

<template>
  <div class="files-page">
    <header class="files-page__header">
      <NButton
        quaternary
        size="small"
        data-files-back
        @click="goBack"
      >
        ← {{ termStore.tabs.length > 0 ? $t('fileManager.backToTerminal') : $t('fileManager.backToHosts') }}
      </NButton>
      <h1>{{ $t('fileManager.titleOf', { name: hostName }) }}</h1>
    </header>
    <div class="flex-1 overflow-hidden">
      <FileManager
        :host-id="hostId"
        :session-id="sessionId"
      />
    </div>
  </div>
</template>

<style scoped>
.files-page { display: flex; flex-direction: column; height: 100dvh; background: var(--na-bg); }
.files-page__header { display: flex; flex-shrink: 0; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--na-border); background: var(--na-surface); }
.files-page__header h1 { min-width: 0; margin: 0; overflow: hidden; color: var(--na-text-strong); font-size: 14px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
</style>
