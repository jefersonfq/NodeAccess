<script setup lang="ts">
import { ref } from 'vue'
import { NDrawer, NDrawerContent } from 'naive-ui'
import { useI18n } from 'vue-i18n'

/** The "?" beside a screen title. The explanation opens on the side, only for who asks. */
defineProps<{ title: string }>()
const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <button
    type="button"
    class="na-help"
    data-screen-help
    :aria-label="t('ui.help', { title })"
    :title="t('ui.help', { title })"
    @click="open = true"
  >
    ?
  </button>
  <NDrawer
    v-model:show="open"
    width="min(560px, 100vw)"
    placement="right"
  >
    <NDrawerContent
      :title="title"
      closable
    >
      <slot />
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.na-help { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; margin-left: 2px; flex: none; border: 1px solid var(--na-border-strong); border-radius: 50%; background: transparent; color: var(--na-text-muted); font-size: 12px; font-weight: 600; line-height: 1; }
.na-help:hover { border-color: var(--na-accent); color: var(--na-accent); }
.na-help:focus-visible { outline: 2px solid var(--na-accent); outline-offset: 2px; }
</style>
