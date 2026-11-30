<script setup lang="ts">
// NA-0210: optional RDP user. The graphical gateway sends it to the remote login (host.sshUser).
import { NFormItem, NInput } from 'naive-ui'
import { useI18n } from 'vue-i18n'

defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; input: [] }>()
const { t } = useI18n()

function update(value: string): void {
  emit('update:modelValue', value)
  emit('input')
}
</script>

<template>
  <NFormItem :label="t('hosts.form.rdpUser')">
    <NInput
      :value="modelValue"
      :input-props="{ id: 'host-form-rdp-user', 'aria-label': t('hosts.form.rdpUser'), 'aria-describedby': 'host-form-rdp-user-hint' }"
      :placeholder="t('hosts.form.rdpUserPlaceholder')"
      autocomplete="off"
      name="rdp-user"
      @update:value="update"
    />
    <template #feedback>
      <span id="host-form-rdp-user-hint">{{ t('hosts.form.rdpUserHint') }}</span>
    </template>
  </NFormItem>
</template>
