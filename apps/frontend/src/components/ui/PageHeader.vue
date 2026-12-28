<script setup lang="ts">
/** Standard top of every screen: title, one line of description, help beside the title, actions on the right. */
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <header class="na-page-header">
    <div class="na-page-header__text">
      <div class="na-page-header__title">
        <h1>{{ title }}</h1>
        <slot name="help" />
      </div>
      <p v-if="description">
        {{ description }}
      </p>
    </div>
    <div
      v-if="$slots.actions"
      class="na-page-header__actions"
    >
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.na-page-header { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px 24px; margin-bottom: var(--na-space-page); }
.na-page-header__text { min-width: 0; flex: 1 1 280px; }
.na-page-header__title { display: flex; align-items: center; gap: 6px; min-height: 28px; }
.na-page-header h1 { margin: 0; color: var(--na-text-strong); font-size: var(--na-title-size); font-weight: 600; line-height: 1.3; }
.na-page-header p { max-width: 68ch; margin: 4px 0 0; color: var(--na-text-muted); font-size: 14px; line-height: 1.5; }
.na-page-header__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
</style>
