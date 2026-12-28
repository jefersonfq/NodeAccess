<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

export interface HomeNumber { key: string; label: string; value: number; route: RouteLocationRaw }

/** Usage of the last 30 days in one quiet line. Each number opens its details. */
defineProps<{ items: HomeNumber[] }>()
const emit = defineEmits<{ open: [route: RouteLocationRaw] }>()
const { t } = useI18n()
</script>

<template>
  <div
    class="home-numbers"
    data-home-numbers
  >
    <button
      v-for="item in items"
      :key="item.key"
      type="button"
      :aria-label="`${item.label}: ${item.value}. ${t('userDashboard.activity.openHint')}`"
      @click="emit('open', item.route)"
    >
      <strong>{{ item.value }}</strong>
      <span>{{ item.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.home-numbers { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); overflow: hidden; border: 1px solid var(--na-border); border-radius: var(--na-radius-card); background: var(--na-surface); }
.home-numbers button { padding: 14px 18px; text-align: left; transition: background-color var(--na-motion); }
.home-numbers button:hover { background: var(--na-accent-soft); }
.home-numbers button:focus-visible { outline: 2px solid var(--na-accent); outline-offset: -2px; }
.home-numbers strong { display: block; color: var(--na-text-strong); font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.2; }
.home-numbers span { color: var(--na-text-muted); font-size: 12px; }
</style>
