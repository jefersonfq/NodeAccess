<script setup lang="ts">
import { NButton, NDropdown, type DropdownOption } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { rowMenuOptions, type RowAction } from './row-menu'

/** The ⋯ menu of a table row or card. `name` identifies the item for screen readers. `options` is for menus built elsewhere. */
defineProps<{ name: string; actions?: RowAction[]; options?: DropdownOption[] }>()
const emit = defineEmits<{ select: [key: string] }>()
const { t } = useI18n()
</script>

<template>
  <NDropdown
    trigger="click"
    placement="bottom-end"
    :options="options ?? rowMenuOptions(actions ?? [])"
    @select="(key: string) => emit('select', key)"
  >
    <NButton
      quaternary
      size="small"
      data-row-menu
      :aria-label="t('ui.rowMenu', { name })"
      :title="t('common.actions')"
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle
          cx="5"
          cy="12"
          r="1.7"
        /><circle
          cx="12"
          cy="12"
          r="1.7"
        /><circle
          cx="19"
          cy="12"
          r="1.7"
        />
      </svg>
    </NButton>
  </NDropdown>
</template>
