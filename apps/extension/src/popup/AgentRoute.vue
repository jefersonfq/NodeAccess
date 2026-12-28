<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import type { AgentTransport, RouteStatus } from '../adapters/agent-transport'

const props = defineProps<{ transport: AgentTransport; busy: boolean; locale: string; disconnect: () => Promise<void> }>()
const state = ref<RouteStatus | null>(null)
const pending = ref(false)
const failed = ref(false)
const restart = ref(false)
const pt = computed(() => props.locale !== 'en')
const text = computed(() => pt.value ? {
  managed: 'Agente pessoal obrigatório · Canal verificado',
  managedOffline: 'Agente obrigatório desconectado. Operações pausadas.',
  active: 'Canal verificado pelo agente pessoal',
  offline: 'Agente desconectado. Operações pausadas.',
  required: 'Sua organização exige o agente pessoal.',
  direct: 'HTTPS direto · Instale o agente pessoal para vincular este navegador.',
  detected: 'Agente detectado · HTTPS direto',
  activate: 'Usar agente', reconnect: 'Reconectar', directButton: 'Voltar ao HTTPS direto',
  notice: 'Após conceder a permissão, reinicie o navegador e escolha Usar agente. A troca encerra a sessão. Conecte-se novamente.',
  error: 'Verifique a permissão, o registro do navegador e a conexão do agente.',
} : {
  managed: 'Personal agent required · Channel verified',
  managedOffline: 'Required agent offline. Operations paused.',
  active: 'Verified personal agent channel', offline: 'Agent disconnected. Operations paused.',
  required: 'Your organization requires a personal agent.', direct: 'Direct HTTPS · Install the personal agent to link this browser.',
  detected: 'Agent detected · Direct HTTPS', activate: 'Use agent', reconnect: 'Reconnect', directButton: 'Return to direct HTTPS',
  notice: 'After granting permission, restart the browser and select Use agent. Switching ends your session. Sign in again.', error: 'Check permission, browser registration and the agent connection.',
})
const managed = computed(() => state.value === 'managed' || state.value === 'managedOffline')
const usingAgent = computed(() => state.value === 'active' || state.value === 'offline')
let checking = false
let timer: ReturnType<typeof setInterval> | undefined
async function refresh(): Promise<void> {
  if (pending.value || checking) return
  checking = true
  try { state.value = await props.transport.status() } catch { state.value = 'offline' }
  finally { checking = false }
}
async function change(direct: boolean): Promise<void> {
  if (props.busy || pending.value) return
  pending.value = true
  failed.value = false
  try {
    if (direct) await props.transport.direct(props.disconnect)
    else await props.transport.activate(props.disconnect)
  } catch (error) {
    restart.value = error instanceof Error && error.message === 'Restart required'
    failed.value = !restart.value
  }
  finally { pending.value = false; await refresh() }
}
function changed(changes: Record<string, unknown>): void {
  if ('agentRequired' in changes || 'agentOffline' in changes) void refresh()
}
onMounted(() => {
  chrome.storage.onChanged.addListener(changed)
  void refresh()
  timer = setInterval(() => { if (usingAgent.value || managed.value) void refresh() }, 15000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  chrome.storage.onChanged.removeListener(changed)
})
</script>

<template>
  <section
    v-if="state"
    class="agent-route"
    data-testid="agent-route"
    :data-route="state"
  >
    <span role="status">{{ text[state] }}</span>
    <details v-if="state !== 'managed'">
      <summary>{{ state === 'active' ? text.directButton : state === 'offline' || state === 'managedOffline' ? text.reconnect : text.activate }}</summary>
      <p role="status">
        {{ restart ? (pt ? 'Permissão concedida. Reinicie o navegador para concluir.' : 'Permission granted. Restart the browser to finish.') : usingAgent || managed ? (pt ? 'Ao trocar de canal, conecte-se novamente.' : 'Sign in again after switching channels.') : text.notice }}
      </p>
      <button
        v-if="state !== 'active'"
        type="button"
        :disabled="busy || pending || restart"
        @click="change(false)"
      >
        {{ state === 'offline' || state === 'managedOffline' ? text.reconnect : text.activate }}
      </button>
      <button
        v-if="usingAgent || state === 'managedOffline'"
        type="button"
        :disabled="busy || pending"
        @click="change(true)"
      >
        {{ state === 'managedOffline' ? (pt ? 'Se a exigência foi removida, iniciar nova autorização por HTTPS' : 'If the requirement was lifted, start a new HTTPS authorization') : text.directButton }}
      </button>
      <p
        v-if="failed"
        role="alert"
      >
        {{ text.error }}
      </p>
    </details>
  </section>
</template>

<style scoped>
.agent-route { padding: 8px 14px; font-size: 12px; line-height: 1.4; border-bottom: 1px solid #8190aa55; }
.agent-route summary { cursor: pointer; text-decoration: underline; }
.agent-route button { margin: 3px 6px 3px 0; }
.agent-route[data-route="active"] span { font-weight: 650; }
</style>
