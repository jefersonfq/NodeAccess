<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { TerminalTab } from '@/stores/terminals'

/** Sessions still open in this browser: one click takes the person back to that tab. */
defineProps<{ tabs: TerminalTab[] }>()
const emit = defineEmits<{ open: [id: string] }>()
const { t } = useI18n()
</script>

<template>
  <section
    class="home-open"
    data-home-open-sessions
  >
    <h2>{{ t('userDashboard.open.title') }}</h2>
    <ul>
      <li
        v-for="tab in tabs"
        :key="tab.id"
      >
        <button
          type="button"
          :aria-label="t('userDashboard.open.back', { name: tab.customName || tab.hostName })"
          @click="emit('open', tab.id)"
        >
          <strong>{{ tab.customName || tab.hostName }}</strong>
          <span aria-hidden="true">{{ t('userDashboard.open.action') }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.home-open { margin-bottom: var(--na-space-page); }
.home-open h2 { margin: 0 0 12px; color: var(--na-text-strong); font-size: 15px; font-weight: 600; }
.home-open ul { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
.home-open button { display: flex; align-items: center; gap: 16px; max-width: 100%; padding: 10px 14px; border: 1px solid var(--na-border); border-radius: var(--na-radius-control); background: var(--na-surface); transition: border-color var(--na-motion); }
.home-open button:hover, .home-open button:focus-visible { border-color: var(--na-accent); }
.home-open strong { min-width: 0; overflow: hidden; color: var(--na-text-strong); font-size: 14px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.home-open span { color: var(--na-accent); font-size: 13px; }
</style>
