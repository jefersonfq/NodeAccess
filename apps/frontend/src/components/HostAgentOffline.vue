<script setup lang="ts">
import { NTooltip } from 'naive-ui'

/** An offline agent blocks the connection: this warning is not one of the optional card details. */
defineProps<{ status: { type: string; label: string; tooltip: string } | null }>()
</script>

<template>
  <div
    v-if="status?.type === 'warning'"
    class="host-agent-offline"
    data-host-agent-offline
  >
    <svg
      class="host-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 4 2.5 20h19zM12 10v4m0 3v.01" />
    </svg>
    <NTooltip
      trigger="hover"
      placement="top"
    >
      <template #trigger>
        <span>{{ status.label }}</span>
      </template>
      {{ status.tooltip }}
    </NTooltip>
  </div>
</template>

<style scoped>
.host-agent-offline { display: flex; align-items: center; gap: 6px; margin-top: auto; padding-top: 12px; color: var(--na-warning-text); font-size: 12px; font-weight: 600; }
.host-icon { width: 14px; height: 14px; flex: 0 0 auto; }
</style>
