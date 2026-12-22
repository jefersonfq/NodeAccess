<script lang="ts">
let panelSequence = 0
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard } from 'naive-ui'

/**
 * Cartão de integração recolhível: o cabeçalho (ícone, nome, estado, liga/desliga)
 * fica sempre visível; o corpo só aparece quando o administrador abre o cartão.
 * O corpo usa v-show para preservar estado e carregamentos dos formulários.
 */
const props = withDefaults(defineProps<{
  /** Identificador estável usado em `?section=<id>` e `#<id>`. */
  panelId: string
  /** Nome exibido no rótulo acessível do botão. */
  name: string
  /** Quando verdadeiro, abre o cartão (alerta, erro ou alteração pendente). */
  attention?: boolean
}>(), { attention: false })

const { t } = useI18n()
panelSequence += 1
const bodyId = `integration-panel-${props.panelId}-${panelSequence}`

function requestedByLocation(): boolean {
  if (typeof window === 'undefined') return false
  const section = new URLSearchParams(window.location.search).get('section')
  return section === props.panelId || window.location.hash === `#${props.panelId}`
}

const open = ref(requestedByLocation() || props.attention)
watch(() => props.attention, (value) => { if (value) open.value = true })

const toggleLabel = computed(() => t(open.value ? 'admin.integrations.panel.collapse' : 'admin.integrations.panel.expand', { name: props.name }))

function toggle(): void { open.value = !open.value }

const INTERACTIVE = 'button, a, input, select, textarea, label, [role="switch"], [role="button"], .n-switch, .n-base-selection'
const SWITCH = '[role="switch"], .n-switch'

function onHeaderClick(event: MouseEvent): void {
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest(SWITCH)) { open.value = true; return }
  if (target?.closest(INTERACTIVE)) return
  if (window.getSelection()?.toString()) return
  toggle()
}

function onHeaderKeydown(event: KeyboardEvent): void {
  const target = event.target instanceof Element ? event.target : null
  if ((event.key === ' ' || event.key === 'Enter') && target?.closest(SWITCH)) open.value = true
}

defineExpose({ open, toggle })
</script>

<template>
  <NCard
    :bordered="false"
    style="background: var(--na-surface-raised);"
    class="mb-4"
    :data-integration-panel="panelId"
    :data-integration-open="open ? 'true' : 'false'"
  >
    <div
      :id="panelId"
      class="flex items-start gap-3 cursor-pointer scroll-mt-4"
      @click="onHeaderClick"
      @keydown="onHeaderKeydown"
    >
      <div class="integration-panel__header flex-1 min-w-0">
        <slot name="header" />
      </div>
      <button
        type="button"
        class="integration-panel__toggle shrink-0"
        :aria-expanded="open ? 'true' : 'false'"
        :aria-controls="bodyId"
        :aria-label="toggleLabel"
        :title="toggleLabel"
        :data-integration-toggle="panelId"
        @click.stop="toggle"
      >
        <svg
          viewBox="0 0 24 24"
          class="w-5 h-5 transition-transform"
          :class="{ 'rotate-180': open }"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        ><path d="M6 9l6 6 6-6" /></svg>
      </button>
    </div>
    <div
      v-show="open"
      :id="bodyId"
      role="region"
      :aria-label="name"
    >
      <slot />
    </div>
  </NCard>
</template>

<style scoped>
.integration-panel__toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin-top: 8px;
  border-radius: 8px;
  color: var(--na-text-muted);
  background: transparent;
}
.integration-panel__toggle:hover { background: var(--na-surface-soft); color: var(--na-text-strong); }
.integration-panel__toggle:focus-visible { outline: 2px solid var(--na-border-strong); outline-offset: 2px; }
/* Telas estreitas: o liga/desliga desce de linha para o nome não ser espremido pela seta. */
@media (max-width: 640px) {
  .integration-panel__header > :deep(.justify-between) { flex-wrap: wrap; row-gap: 8px; }
  .integration-panel__header :deep(.items-center.gap-2) { flex-wrap: wrap; row-gap: 4px; }
  .integration-panel__header :deep(.font-semibold) { word-break: normal; overflow-wrap: normal; }
}
</style>
