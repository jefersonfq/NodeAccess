<script setup lang="ts">
import { computed } from 'vue'
import { NButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { markNoticeSeen, noticesReady, seenNotices, type ContextNoticeTopic } from '@/services/context-notices.service'

/** Short guidance shown once per person and subject. It never blocks the screen. */
const props = defineProps<{ topic: ContextNoticeTopic }>()
const { t } = useI18n()
const visible = computed(() => noticesReady.value && !seenNotices.value.includes(props.topic))
</script>

<template>
  <aside
    v-if="visible"
    class="na-notice"
    :data-context-notice="topic"
    :aria-label="t(`contextNotices.${topic}.title`)"
  >
    <div class="na-notice__text">
      <strong>{{ t(`contextNotices.${topic}.title`) }}</strong>
      <p>{{ t(`contextNotices.${topic}.text`) }}</p>
    </div>
    <div class="na-notice__actions">
      <RouterLink
        :to="`/security#security-${topic}`"
        target="_blank"
        rel="noopener"
      >
        {{ t('contextNotices.more') }}
      </RouterLink>
      <NButton
        size="small"
        data-notice-understood
        @click="markNoticeSeen(topic)"
      >
        {{ t('contextNotices.understood') }}
      </NButton>
    </div>
  </aside>
</template>

<style scoped>
.na-notice { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; margin-bottom: var(--na-space-section); padding: 12px 16px; border-radius: var(--na-radius-card); background: var(--na-accent-soft); }
.na-notice__text { min-width: 0; flex: 1 1 300px; }
.na-notice strong { color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.na-notice p { margin: 2px 0 0; color: var(--na-text); font-size: 13px; line-height: 1.5; }
.na-notice__actions { display: flex; align-items: center; gap: 16px; }
.na-notice a { color: var(--na-accent); font-size: 13px; }
.na-notice a:hover { text-decoration: underline; }
</style>
