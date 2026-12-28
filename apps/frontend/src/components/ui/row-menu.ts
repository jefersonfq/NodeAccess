import { h, type VNode } from 'vue'
import type { DropdownOption } from 'naive-ui'

export interface RowAction {
  key: string
  label: string
  /** Destructive: always last, separated and in red. */
  danger?: boolean
  disabled?: boolean
}

/** Options of the ⋯ menu: destructive actions go last, after a divider, no matter the given order. */
export function rowMenuOptions(actions: RowAction[]): DropdownOption[] {
  const option = (action: RowAction): DropdownOption => ({
    key: action.key,
    disabled: action.disabled,
    label: action.danger ? (): VNode => h('span', { class: 'na-danger-text' }, action.label) : action.label,
  })
  const safe = actions.filter((action) => !action.danger).map(option)
  const danger = actions.filter((action) => action.danger).map(option)
  return safe.length && danger.length ? [...safe, { key: 'danger-divider', type: 'divider' }, ...danger] : [...safe, ...danger]
}
