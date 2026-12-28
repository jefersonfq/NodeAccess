<script setup lang="ts">
import { computed } from 'vue'
import { NButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'

/** A list that failed to load. With `loadedAt`, the last good data stays on screen and this says how old it is. */
const props = defineProps<{ loadedAt: Date | null; loading: boolean }>()
defineEmits<{ retry: [] }>()
const { t, d } = useI18n()
const text = computed(() => props.loadedAt
  ? t('loadProblem.stale', { time: d(props.loadedAt, 'short') })
  : t('loadProblem.failed'))
</script>

<template>
  <div
    class="na-load-problem"
    role="status"
    :data-load-problem="loadedAt ? 'stale' : 'failed'"
  >
    <p>{{ text }}</p>
    <NButton
      size="small"
      :loading="loading"
      @click="$emit('retry')"
    >
      {{ t('common.retry') }}
    </NButton>
  </div>
</template>

<style scoped>
.na-load-problem { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 16px; padding: 10px 16px; border: 1px solid var(--na-border); border-left: 3px solid var(--na-warning-text); border-radius: var(--na-radius-card); background: var(--na-surface); }
.na-load-problem p { flex: 1 1 260px; margin: 0; color: var(--na-text); font-size: 14px; line-height: 1.5; }
</style>
