<script setup lang="ts">
/** Empty screen in three parts: what goes here, why it helps, and the next step (default slot). */
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <div class="na-empty">
    <h2>{{ title }}</h2>
    <p v-if="description">
      {{ description }}
    </p>
    <div
      v-if="$slots.default"
      class="na-empty__action"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped>
.na-empty { display: flex; flex-direction: column; align-items: center; padding: 48px 16px; text-align: center; }
.na-empty h2 { margin: 0; color: var(--na-text-strong); font-size: 16px; font-weight: 600; }
.na-empty p { max-width: 46ch; margin: 6px 0 0; color: var(--na-text-muted); font-size: 14px; line-height: 1.5; }
.na-empty__action { margin-top: 16px; }
</style>
