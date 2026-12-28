<script setup lang="ts" generic="T extends string">
/** Two to five short choices side by side. The chosen one gets the highlight background; blue stays for the main action. */
defineProps<{ options: ReadonlyArray<{ value: T; label: string }>; label: string }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div
    class="na-segmented"
    role="group"
    :aria-label="label"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="model === option.value"
      :data-segment="option.value"
      @click="model = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
.na-segmented { display: inline-flex; flex-wrap: wrap; max-width: 100%; padding: 2px; border: 1px solid var(--na-border); border-radius: 8px; }
.na-segmented button { min-height: 28px; padding: 0 12px; border-radius: 6px; color: var(--na-text-muted); font-size: 13px; }
.na-segmented button:hover { color: var(--na-text-strong); }
.na-segmented button[aria-pressed='true'] { background: var(--na-highlight); color: var(--na-text-strong); font-weight: 500; }
.na-segmented button:focus-visible { outline: 2px solid var(--na-accent); outline-offset: 1px; }
</style>
