<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ContextNoticeTopic } from '@/services/context-notices.service'

/** Discreet way back to a subject of the Security Center, beside the screen title. */
defineProps<{ topic: ContextNoticeTopic }>()
const { t } = useI18n()
</script>

<template>
  <RouterLink
    class="na-topic-link"
    :to="`/security#security-${topic}`"
    target="_blank"
    rel="noopener"
    :data-security-topic="topic"
    :aria-label="t('contextNotices.about', { topic: t(`contextNotices.${topic}.title`) })"
    :title="t('contextNotices.about', { topic: t(`contextNotices.${topic}.title`) })"
  >
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" /><path d="M9 12l2 2 4-4" />
    </svg>
  </RouterLink>
</template>

<style scoped>
.na-topic-link { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; flex: none; border-radius: var(--na-radius-control); color: var(--na-text-subtle); }
.na-topic-link:hover { background: var(--na-accent-soft); color: var(--na-accent); }
.na-topic-link:focus-visible { outline: 2px solid var(--na-accent); outline-offset: 2px; }
</style>
