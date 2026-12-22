<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { NButton, NInput, NProgress, NText, useMessage } from 'naive-ui'
import { SftpUploadQueue, type UploadItem } from '@/services/sftp-upload-queue'
const props = defineProps<{ hostId: number; scope: string }>()
const emit = defineEmits<{ published: [directory: string] }>()
const message = useMessage(), items = shallowRef<UploadItem[]>([]), names = shallowRef<Record<string, string>>({})
let queue: SftpUploadQueue
function initialize(): void {
  queue = new SftpUploadQueue(() => { items.value = [...queue.items] }, item => emit('published', item.directory), `na-upload:${props.scope}:${props.hostId}`)
  items.value = [...queue.items]
}
initialize()
watch(() => [props.scope, props.hostId], (value, old) => { queue.dispose(value[0] !== old[0]); initialize() })
onBeforeUnmount(() => queue.dispose(false))
function enqueue(files: File[], directory: string): void { queue.enqueue(files, props.hostId, directory) }
defineExpose({ enqueue })
async function perform(work: () => Promise<void>): Promise<void> { try { await work() } catch (error) { message.error(error instanceof Error ? error.message : 'Não foi possível executar a ação.') } }
function select(item: UploadItem, event: Event): void {
  const input = event.target as HTMLInputElement, file = input.files?.[0]; input.value = ''
  if (file) void perform(() => queue.resume(item, file))
}
const labels: Record<UploadItem['state'], string> = { queued: 'Na fila', running: 'Transferindo ou verificando', paused: 'Pausado', conflict: 'Nome já existe', done: 'Publicado', cancelled: 'Cancelado', error: 'Falha', unknown: 'Resultado não confirmado', reselect: 'Selecione o arquivo para retomar' }
</script>
<template>
  <section
    v-if="items.length"
    class="upload-queue"
    aria-label="Fila de envios"
  >
    <header>
      <strong>Envios ({{ items.length }}/8)</strong><NText depth="3">
        Até 32 MiB por arquivo. Pausa e cancelamento aguardam o chunk atual. Em caso de conflito, os demais itens continuam.
      </NText>
    </header>
    <ul>
      <li
        v-for="item in items"
        :key="item.key"
      >
        <strong class="filename">{{ item.name }}</strong><span role="status">{{ labels[item.state] }}</span>
        <NProgress
          type="line"
          :percentage="item.state === 'done' ? 100 : item.size ? Math.floor((item.operation?.confirmedBytes ?? 0) / item.size * 100) : 0"
          :show-indicator="true"
        />
        <p
          v-if="item.error"
          role="alert"
        >
          {{ item.error }}
        </p>
        <p v-if="item.pause && item.state === 'running'">
          Pausa solicitada; aguardando confirmação.
        </p>
        <p v-if="item.cancel && item.state === 'running'">
          Cancelamento solicitado; publicação não é desfeita.
        </p>
        <p v-if="item.operation?.cleanupStatus === 'pending' || item.operation?.cleanupStatus === 'unknown'">
          Limpeza do temporário pendente. A reserva permanece até confirmação.
        </p>
        <div class="actions">
          <NButton
            v-if="['queued', 'running'].includes(item.state)"
            size="tiny"
            :disabled="item.pause || item.cancel"
            @click="queue.pause(item)"
          >
            Pausar
          </NButton>
          <NButton
            v-if="['queued', 'running', 'paused', 'conflict', 'reselect'].includes(item.state)"
            size="tiny"
            :disabled="item.cancel"
            @click="perform(() => queue.cancel(item))"
          >
            Cancelar
          </NButton>
          <NButton
            v-if="item.state === 'paused' && item.file"
            size="tiny"
            @click="perform(() => queue.resume(item))"
          >
            Retomar
          </NButton>
          <NButton
            v-if="['error', 'cancelled'].includes(item.state) && item.file"
            size="tiny"
            @click="perform(() => queue.retry(item))"
          >
            Repetir como novo envio
          </NButton>
          <NButton
            v-if="item.operation && item.state !== 'running'"
            size="tiny"
            @click="perform(() => queue.refresh(item))"
          >
            Consultar estado / limpeza
          </NButton>
          <label v-if="['paused', 'reselect'].includes(item.state)">Reselecionar arquivo<input
            type="file"
            :aria-label="`Reselecionar ${item.name}`"
            @change="select(item, $event)"
          ></label>
          <template v-if="item.state === 'conflict'">
            <NButton
              size="tiny"
              @click="perform(() => queue.publish(item, undefined, true))"
            >
              Manter ambos
            </NButton><NInput
              :value="names[item.key] ?? ''"
              placeholder="Novo nome"
              :input-props="{ 'aria-label': `Novo nome para ${item.name}` }"
              @update:value="value => { names = { ...names, [item.key]: value } }"
            /><NButton
              size="tiny"
              :disabled="!names[item.key]"
              @click="perform(() => queue.publish(item, names[item.key]))"
            >
              Publicar com novo nome
            </NButton>
          </template>
          <NButton
            v-if="['done', 'cancelled', 'error'].includes(item.state) && (!item.operation || ['none', 'removed'].includes(item.operation.cleanupStatus))"
            size="tiny"
            @click="queue.remove(item)"
          >
            Remover da fila
          </NButton>
        </div>
      </li>
    </ul>
  </section>
</template>
<style scoped>
.upload-queue { flex-shrink: 0; border-top: 1px solid var(--na-border); padding: 8px 12px; max-height: 240px; overflow: auto; background: var(--na-bg-secondary); }
header { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; } ul { list-style: none; margin: 0; padding: 0; } li { border-bottom: 1px solid var(--na-border); padding: 8px 0; font-size: 12px; }
.filename { display: block; overflow-wrap: anywhere; } .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; } .actions :deep(.n-input) { max-width: 200px; } p { overflow-wrap: anywhere; }
</style>
