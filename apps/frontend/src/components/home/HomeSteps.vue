<script setup lang="ts">
import { computed } from 'vue'
import { NButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import type { HomeStep } from '@/services/home-story'

/** First steps. Only the next pending step has a button, so there is always one clear thing to do. */
const props = defineProps<{ steps: HomeStep[] }>()
const emit = defineEmits<{ go: [] }>()
const { t } = useI18n()
const next = computed(() => props.steps.find((step) => !step.done)?.key)
</script>

<template>
  <section
    class="home-steps"
    data-home-steps
    :aria-label="t('userDashboard.steps.title')"
  >
    <h2>{{ t('userDashboard.steps.title') }}</h2>
    <ol>
      <li
        v-for="(step, index) in steps"
        :key="step.key"
        :data-step="step.key"
        :data-done="step.done"
        :aria-current="step.key === next ? 'step' : undefined"
      >
        <span
          class="home-steps__mark"
          aria-hidden="true"
        >{{ step.done ? '✓' : index + 1 }}</span>
        <div>
          <strong>{{ t(`userDashboard.steps.${step.key}.title`) }}</strong>
          <p>{{ step.done ? t('userDashboard.steps.done') : t(`userDashboard.steps.${step.key}.text`) }}</p>
          <NButton
            v-if="step.key === next && step.key !== 'askHost'"
            type="primary"
            size="small"
            @click="emit('go')"
          >
            {{ t(`userDashboard.steps.${step.key}.action`) }}
          </NButton>
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.home-steps { margin-bottom: var(--na-space-page); }
.home-steps h2 { margin: 0 0 12px; color: var(--na-text-strong); font-size: 15px; font-weight: 600; }
.home-steps ol { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: var(--na-space-section); margin: 0; padding: 0; list-style: none; }
.home-steps li { display: flex; gap: 12px; padding: 16px; border: 1px solid var(--na-border); border-radius: var(--na-radius-card); background: var(--na-surface); }
.home-steps li[aria-current] { border-color: var(--na-accent); }
.home-steps__mark { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; flex: none; border-radius: 50%; background: var(--na-highlight); color: var(--na-text-muted); font-size: 13px; font-weight: 600; }
.home-steps li[aria-current] .home-steps__mark { background: var(--na-accent-fill); color: var(--na-accent-on-fill); }
.home-steps li[data-done='true'] .home-steps__mark { color: var(--na-success-text); }
.home-steps strong { color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.home-steps p { margin: 2px 0 10px; color: var(--na-text-muted); font-size: 13px; line-height: 1.5; }
.home-steps li[data-done='true'] p { margin-bottom: 0; }
</style>
