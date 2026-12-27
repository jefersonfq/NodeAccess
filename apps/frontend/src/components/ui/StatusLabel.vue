<script setup lang="ts">
/** State as a colored dot plus a word: the color never speaks alone. */
withDefaults(defineProps<{ tone?: 'success' | 'warning' | 'danger' | 'neutral' }>(), { tone: 'neutral' })
</script>

<template>
  <span
    class="na-status"
    :data-tone="tone"
  ><slot /></span>
</template>

<style scoped>
.na-status { --tone: var(--na-text-subtle); display: inline-flex; align-items: center; gap: 7px; color: var(--na-text); white-space: nowrap; }
.na-status::before { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--tone); content: ''; }
.na-status[data-tone='success'] { --tone: var(--na-success-text); }
.na-status[data-tone='warning'] { --tone: var(--na-warning-text); }
.na-status[data-tone='danger'] { --tone: var(--na-danger-text); }
</style>
