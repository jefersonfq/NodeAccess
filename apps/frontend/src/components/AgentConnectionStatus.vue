<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert } from 'naive-ui'
import type { AgentInfo } from '@/services/agent.service'
import { agentConnectionDiagnostic } from '@/services/agent-presentation.service'
const props = defineProps<{ agent: AgentInfo }>()
const { t } = useI18n()
const diagnostic = computed(() => agentConnectionDiagnostic(props.agent, t))
</script>
<template>
  <NAlert
    v-if="diagnostic"
    type="warning"
    :show-icon="false"
    class="mb-3"
    data-testid="agent-connection-diagnostic"
  >
    <p class="font-medium">
      {{ diagnostic.message }}
    </p>
    <p class="mt-1">
      {{ diagnostic.action }}
    </p>
    <p class="mt-1 text-xs">
      {{ t('agents.waitingConnection') }}
    </p>
    <p
      v-if="diagnostic.code"
      class="mt-1 text-xs"
    >
      {{ t('agents.reference', { reference: diagnostic.code }) }}
    </p>
  </NAlert>
  <p
    v-else
    class="mb-3 text-xs"
    data-testid="agent-connection-healthy"
  >
    {{ t('agents.channelReady') }}
  </p>
</template>
