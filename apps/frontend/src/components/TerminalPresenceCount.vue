<script setup lang="ts">
/** Other people connected to the host. Nothing is shown when the user is alone. */
defineProps<{ count: number }>()
</script>

<template>
  <span
    v-if="count"
    data-terminal-presence-count
    class="absolute right-0 top-0 rounded bg-blue-700 px-1 text-[10px] text-white"
    style="color: #fff !important"
    aria-hidden="true"
  >{{ count }}</span>
</template>
