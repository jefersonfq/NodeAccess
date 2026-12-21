<script setup lang="ts">
/**
 * NA-0226 — platform view of connected devices: numbers per tenant only (no IP, browser or user identity).
 * Details of a tenant's users are reached by managing that tenant (audited impersonation) and opening its report.
 */
import { computed, onMounted, ref } from 'vue'
import { NAlert, NButton, NCard, NDataTable, NSelect, NSpin, NText, type DataTableColumns } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { connectedDevicesService, type PlatformDeviceSummary } from '@/services/connected-devices.service'

type TenantRow = PlatformDeviceSummary['tenants'][number]
const { t } = useI18n()
const loading = ref(true), error = ref(false), periodDays = ref(30)
const summary = ref<PlatformDeviceSummary | null>(null)
const periodOptions = computed(() => [7, 15, 30, 60, 90].map(value => ({ label: t('admin.deviceReport.days', { count: value }), value })))
const totals = computed(() => (summary.value?.tenants ?? []).reduce((sum, row) => ({
  usersWithDevices: sum.usersWithDevices + row.usersWithDevices, activeDevices: sum.activeDevices + row.activeDevices,
  newDevices: sum.newDevices + row.newDevices, usersWithManyDevices: sum.usersWithManyDevices + row.usersWithManyDevices,
}), { usersWithDevices: 0, activeDevices: 0, newDevices: 0, usersWithManyDevices: 0 }))
const cards = computed(() => [
  { key: 'users', label: t('admin.deviceReport.usersWithDevices'), value: totals.value.usersWithDevices },
  { key: 'active', label: t('admin.deviceReport.activeDevices'), value: totals.value.activeDevices },
  { key: 'new', label: t('admin.deviceReport.newDevices'), value: totals.value.newDevices },
  { key: 'many', label: t('admin.deviceReport.usersWithMany'), value: totals.value.usersWithManyDevices },
])
const maxDay = computed(() => Math.max(1, ...(summary.value?.newPerDay ?? []).map(day => day.total)))
const columns = computed<DataTableColumns<TenantRow>>(() => [
  { title: t('platformDevices.tenant'), key: 'tenantName', minWidth: 200 },
  { title: t('admin.deviceReport.usersWithDevices'), key: 'usersWithDevices', width: 160 },
  { title: t('admin.deviceReport.activeDevices'), key: 'activeDevices', width: 160 },
  { title: t('admin.deviceReport.newDevices'), key: 'newDevices', width: 160 },
  { title: t('admin.deviceReport.usersWithMany'), key: 'usersWithManyDevices', width: 180 },
])

async function load(): Promise<void> {
  loading.value = true; error.value = false
  try { summary.value = await connectedDevicesService.platformSummary(periodDays.value) } catch { error.value = true } finally { loading.value = false }
}
onMounted(() => { void load() })
defineExpose({ load })
</script>

<template>
  <div
    class="p-6"
    data-testid="platform-devices"
  >
    <div class="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold text-white">
          {{ t('platformDevices.title') }}
        </h1>
        <NText
          depth="3"
          class="text-sm"
        >
          {{ t('platformDevices.description') }}
        </NText>
      </div>
      <div class="flex items-center gap-2">
        <NSelect
          v-model:value="periodDays"
          :options="periodOptions"
          style="width: 130px"
          @update:value="load"
        />
        <NButton
          size="small"
          ghost
          @click="load"
        >
          {{ t('admin.deviceReport.refresh') }}
        </NButton>
      </div>
    </div>
    <NAlert
      v-if="error"
      type="error"
      :title="t('admin.deviceReport.loadError')"
      class="mb-4"
    />
    <NSpin :show="loading">
      <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div
          v-for="card in cards"
          :key="card.key"
          class="na-item rounded-lg border px-4 py-3"
        >
          <div class="text-xs uppercase tracking-[0.12em] text-gray-500">
            {{ card.label }}
          </div>
          <div class="mt-1 text-3xl font-semibold text-white">
            {{ card.value }}
          </div>
        </div>
      </div>
      <NCard
        :bordered="false"
        class="na-card mt-4"
        :title="t('platformDevices.newPerDay')"
      >
        <div
          v-if="summary?.newPerDay.length"
          class="flex h-28 items-end gap-1"
          role="img"
          :aria-label="t('platformDevices.newPerDay')"
        >
          <div
            v-for="day in summary.newPerDay"
            :key="day.day"
            class="platform-devices__bar flex-1 rounded-t"
            :style="{ height: `${Math.max(4, (day.total / maxDay) * 100)}%` }"
            :title="`${day.day}: ${day.total}`"
          />
        </div>
        <NText
          v-else
          depth="3"
        >
          {{ t('platformDevices.noNew') }}
        </NText>
      </NCard>
      <NCard
        :bordered="false"
        class="na-card mt-4"
        :title="t('platformDevices.byTenant')"
      >
        <p class="mb-3 text-xs text-gray-500">
          {{ t('platformDevices.privacy') }}
        </p>
        <NDataTable
          :columns="columns"
          :data="summary?.tenants ?? []"
          :row-key="(row: TenantRow) => row.tenantId"
          :bordered="false"
          size="small"
        />
      </NCard>
    </NSpin>
  </div>
</template>

<style scoped>
.platform-devices__bar { background: #3b82f6; min-width: 4px; }
</style>
