<script setup lang="ts">
/** NA-0226 — tenant device policy: history retention (7–730 days, default 90) and the new-device alert. */
import { onMounted, ref } from 'vue'
import { NAlert, NButton, NFormItem, NInputNumber, NSpin, NSwitch, NText, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { connectedDevicesService } from '@/services/connected-devices.service'

const MIN = 7, MAX = 730
const { t } = useI18n()
const message = useMessage()
const retentionDays = ref<number | null>(90), alertEnabled = ref(true)
const loading = ref(true), saving = ref(false), failed = ref(false)

async function load(): Promise<void> {
  loading.value = true; failed.value = false
  try {
    const policy = await connectedDevicesService.policy()
    retentionDays.value = policy.retentionDays; alertEnabled.value = policy.newDeviceAlertEnabled
  } catch { failed.value = true } finally { loading.value = false }
}
async function save(): Promise<void> {
  const days = retentionDays.value
  if (days === null || !Number.isInteger(days) || days < MIN || days > MAX) { message.error(t('admin.devicePolicy.invalid', { min: MIN, max: MAX })); return }
  saving.value = true
  try {
    const saved = await connectedDevicesService.savePolicy({ retentionDays: days, newDeviceAlertEnabled: alertEnabled.value })
    retentionDays.value = saved.retentionDays; alertEnabled.value = saved.newDeviceAlertEnabled
    message.success(t('admin.devicePolicy.saved'))
  } catch { message.error(t('admin.devicePolicy.error')) } finally { saving.value = false }
}
onMounted(() => { void load() })
defineExpose({ load, save, retentionDays, alertEnabled })
</script>

<template>
  <div data-testid="device-policy-card">
    <NAlert
      v-if="failed"
      type="error"
      class="mb-3"
    >
      {{ t('admin.devicePolicy.loadError') }}
    </NAlert>
    <NSpin :show="loading">
      <div class="flex flex-col gap-2">
        <NFormItem
          :label="t('admin.devicePolicy.retention')"
          :show-feedback="false"
        >
          <NInputNumber
            v-model:value="retentionDays"
            :min="MIN"
            :max="MAX"
            :precision="0"
            style="width: 160px"
            data-testid="device-policy-retention"
          >
            <template #suffix>
              {{ t('admin.devicePolicy.days') }}
            </template>
          </NInputNumber>
        </NFormItem>
        <NText
          depth="3"
          class="text-xs"
        >
          {{ t('admin.devicePolicy.retentionHelp', { min: MIN, max: MAX }) }}
        </NText>
        <div class="mt-2 flex items-center gap-3">
          <NSwitch
            v-model:value="alertEnabled"
            data-testid="device-policy-alert"
          />
          <span class="text-sm">{{ t('admin.devicePolicy.alert') }}</span>
        </div>
        <NText
          depth="3"
          class="text-xs"
        >
          {{ t('admin.devicePolicy.alertHelp') }}
        </NText>
        <div class="mt-3">
          <NButton
            type="primary"
            :loading="saving"
            :disabled="loading"
            data-testid="device-policy-save"
            @click="save"
          >
            {{ t('common.save') }}
          </NButton>
        </div>
      </div>
    </NSpin>
  </div>
</template>
