<script setup lang="ts">
import { ref } from 'vue'
import { NButton, NCheckbox, NPopover } from 'naive-ui'
import { HOST_CARD_FIELDS, hiddenHostCardFields, setHostCardFieldVisible } from '@/services/host-view-preferences.service'

defineProps<{ canBulk: boolean; bulkMode: boolean; cards: boolean }>()
const emit = defineEmits<{ toggleBulk: []; history: [] }>()
const show = ref(false)

function choose(action: 'toggleBulk' | 'history'): void {
  show.value = false
  if (action === 'history') emit('history')
  else emit('toggleBulk')
}
</script>

<template>
  <NPopover
    v-if="canBulk || cards"
    v-model:show="show"
    trigger="click"
    placement="bottom-end"
    :show-arrow="false"
  >
    <template #trigger>
      <NButton
        data-testid="hosts-view-options"
        :aria-expanded="show"
      >
        {{ $t('hosts.viewOptions.open') }}
      </NButton>
    </template>
    <div
      class="hosts-view-options"
      @keydown.esc.stop="show = false"
    >
      <template v-if="canBulk">
        <NButton
          quaternary
          size="small"
          @click="choose('toggleBulk')"
        >
          {{ bulkMode ? $t('hosts.bulk.exitMode') : $t('hosts.bulk.enterMode') }}
        </NButton>
        <NButton
          quaternary
          size="small"
          @click="choose('history')"
        >
          {{ $t('hosts.bulk.history.open') }}
        </NButton>
      </template>
      <fieldset
        v-if="cards"
        class="hosts-card-fields"
      >
        <legend>{{ $t('hosts.viewOptions.cardFields') }}</legend>
        <NCheckbox
          v-for="field in HOST_CARD_FIELDS"
          :key="field"
          :data-card-field="field"
          :checked="!hiddenHostCardFields.includes(field)"
          @update:checked="(checked) => setHostCardFieldVisible(field, checked)"
        >
          {{ $t(`hosts.viewOptions.fields.${field}`) }}
        </NCheckbox>
        <p>{{ $t('hosts.viewOptions.agentNotice') }}</p>
      </fieldset>
    </div>
  </NPopover>
</template>

<style scoped>
.hosts-view-options { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; max-width: 260px; }
.hosts-card-fields { display: grid; gap: 6px; margin: 0; padding: 4px 8px; border: 0; }
.hosts-card-fields legend { padding: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--na-text-muted); }
.hosts-card-fields p { margin: 4px 0 0; font-size: 12px; line-height: 1.4; color: var(--na-text-muted); }
</style>
