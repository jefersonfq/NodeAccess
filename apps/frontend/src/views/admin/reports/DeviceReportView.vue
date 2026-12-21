<script setup lang="ts">
/**
 * NA-0226 — devices of the tenant's users: active devices, new ones in the period, live sessions and
 * browser extensions. Disconnecting a device ends its sessions and closes the terminals they opened;
 * forgetting it also makes its next login count as new.
 */
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NAlert, NButton, NCard, NCheckbox, NDataTable, NInput, NPagination, NSelect, NSpin, NTag, NText, useDialog, useMessage, type DataTableColumns } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { connectedDevicesService, deviceLabel, deviceReportCsv, type DeviceReport, type DeviceReportQuery, type DeviceReportRow } from '@/services/connected-devices.service'
import type { VNodeChild } from 'vue'

const LIMIT = 30
const { t, d } = useI18n()
const router = useRouter(), dialog = useDialog(), message = useMessage()
const loading = ref(true), error = ref(false), exporting = ref(false), busy = ref<number | null>(null)
const report = ref<DeviceReport | null>(null)
const periodDays = ref(30), search = ref(''), authMethod = ref<string | null>(null), onlyNew = ref(false), page = ref(1)

const periodOptions = computed(() => [7, 15, 30, 60, 90, 180].map(value => ({ label: t('admin.deviceReport.days', { count: value }), value })))
// Naive shows the placeholder (not a null option) for an empty value, so "all methods" is the placeholder.
const methodOptions = ['local', 'ldap', 'oidc', 'google', 'radius', 'break_glass'].map(value => ({ label: value, value }))
const summaryCards = computed(() => {
  const s = report.value?.summary
  return [
    { key: 'users', label: t('admin.deviceReport.usersWithDevices'), value: s?.usersWithDevices ?? 0 },
    { key: 'active', label: t('admin.deviceReport.activeDevices'), value: s?.activeDevices ?? 0 },
    { key: 'new', label: t('admin.deviceReport.newDevices'), value: s?.newDevices ?? 0 },
    { key: 'many', label: t('admin.deviceReport.usersWithMany'), value: s?.usersWithManyDevices ?? 0 },
  ]
})
const when = (value: string): string => d(new Date(value), 'short')
const query = (extra: { page?: number; limit?: number } = {}): DeviceReportQuery => ({
  periodDays: periodDays.value, search: search.value.trim() || undefined, authMethod: authMethod.value ?? undefined, onlyNew: onlyNew.value,
  page: page.value, limit: LIMIT, ...extra,
})

async function load(): Promise<void> {
  loading.value = true; error.value = false
  try { report.value = await connectedDevicesService.report(query()) } catch { error.value = true } finally { loading.value = false }
}
function searchReport(): void { page.value = 1; void load() }

function act(row: DeviceReportRow, kind: 'disconnect' | 'forget'): void {
  const name = `${deviceLabel(row, t('profile.devices.unknownBrowser'))} — ${row.userName}`
  dialog.warning({
    title: t(`admin.deviceReport.${kind}Title`),
    content: t(`admin.deviceReport.${kind}Confirm`, { name }),
    positiveText: t(`admin.deviceReport.${kind}`), negativeText: t('common.cancel'), positiveButtonProps: { type: 'error' },
    onPositiveClick: async () => {
      busy.value = row.deviceId
      try {
        const revoked = kind === 'disconnect' ? await connectedDevicesService.adminDisconnect(row.deviceId) : await connectedDevicesService.adminForget(row.deviceId)
        message.success(t(`admin.deviceReport.${kind}Done`, { count: revoked }))
      } catch { message.error(t('admin.deviceReport.actionError')) } finally { busy.value = null; await load() }
    },
  })
}

async function exportCsv(): Promise<void> {
  exporting.value = true
  try {
    const rows: DeviceReportRow[] = []
    for (let current = 1; current <= 20; current++) {
      const chunk = await connectedDevicesService.report(query({ page: current, limit: 500 }))
      rows.push(...chunk.rows)
      if (rows.length >= chunk.total || !chunk.rows.length) break
    }
    const headers = ['user', 'email', 'device', 'browser', 'os', 'lastIp', 'method', 'firstSeen', 'lastSeen', 'logins', 'activeSessions', 'extensions', 'new']
      .map(key => t(`admin.deviceReport.csv.${key}`))
    const csv = deviceReportCsv(rows, headers, [t('common.yes'), t('common.no')])
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url; link.download = `dispositivos-${new Date().toISOString().slice(0, 10)}.csv`; link.click()
    URL.revokeObjectURL(url)
  } catch { message.error(t('admin.deviceReport.exportError')) } finally { exporting.value = false }
}

const columns = computed<DataTableColumns<DeviceReportRow>>(() => [
  { title: t('admin.deviceReport.user'), key: 'user', minWidth: 200, render: (row): VNodeChild => h('div', [
    h(NText, { strong: true }, () => row.userName),
    h(NText, { depth: 3, style: 'display:block;font-size:11px' }, () => row.userEmail),
  ]) },
  { title: t('admin.deviceReport.device'), key: 'device', minWidth: 180, render: (row): VNodeChild => h('div', { class: 'flex flex-wrap items-center gap-1' }, [
    h('span', deviceLabel(row, t('profile.devices.unknownBrowser'))),
    row.isNew ? h(NTag, { size: 'small', type: 'warning' }, () => t('admin.deviceReport.new')) : null,
  ]) },
  { title: t('admin.deviceReport.lastIp'), key: 'lastIp', width: 140, render: (row): VNodeChild => row.lastIp ?? '—' },
  { title: t('admin.deviceReport.method'), key: 'lastAuthMethod', width: 100, render: (row): VNodeChild => row.lastAuthMethod ?? '—' },
  { title: t('admin.deviceReport.firstSeen'), key: 'firstSeenAt', width: 140, render: (row): VNodeChild => when(row.firstSeenAt) },
  { title: t('admin.deviceReport.lastSeen'), key: 'lastSeenAt', width: 140, render: (row): VNodeChild => when(row.lastSeenAt) },
  { title: t('admin.deviceReport.sessions'), key: 'activeSessions', width: 90, render: (row): VNodeChild => h(NText, { strong: row.activeSessions > 0 }, () => row.activeSessions) },
  { title: t('admin.deviceReport.extensions'), key: 'extensions', width: 100, render: (row): VNodeChild => row.extensions },
  { title: '', key: 'actions', width: 200, fixed: 'right', render: (row): VNodeChild => h('div', { class: 'flex justify-end gap-2' }, [
    h(NButton, { size: 'tiny', type: 'error', secondary: true, disabled: row.activeSessions === 0 || busy.value !== null, loading: busy.value === row.deviceId,
      'data-testid': `device-report-disconnect-${row.deviceId}`, onClick: () => act(row, 'disconnect') }, () => t('admin.deviceReport.disconnect')),
    h(NButton, { size: 'tiny', type: 'error', quaternary: true, disabled: busy.value !== null,
      'data-testid': `device-report-forget-${row.deviceId}`, onClick: () => act(row, 'forget') }, () => t('admin.deviceReport.forget')),
  ]) },
])

onMounted(() => { void load() })
defineExpose({ load, exportCsv, act })
</script>

<template>
  <div
    class="p-6"
    data-testid="device-report"
  >
    <div class="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <NButton
          text
          size="small"
          style="color:#9ca3af;margin-bottom:10px"
          @click="router.push({ name: 'admin-reports' })"
        >
          {{ t('admin.deviceReport.back') }}
        </NButton>
        <h1 class="text-xl font-semibold text-white">
          {{ t('admin.deviceReport.title') }}
        </h1>
        <NText
          depth="3"
          class="text-sm"
        >
          {{ t('admin.deviceReport.description') }}
        </NText>
      </div>
      <div class="flex gap-2">
        <NButton
          size="small"
          ghost
          :loading="exporting"
          data-testid="device-report-export"
          @click="exportCsv"
        >
          {{ t('admin.deviceReport.export') }}
        </NButton>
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

    <NCard
      :bordered="false"
      class="na-card mb-4"
    >
      <div class="flex flex-wrap items-center gap-3">
        <NSelect
          v-model:value="periodDays"
          :options="periodOptions"
          style="width: 130px"
          @update:value="searchReport"
        />
        <NSelect
          v-model:value="authMethod"
          :options="methodOptions"
          :placeholder="t('admin.deviceReport.allMethods')"
          clearable
          style="width: 160px"
          @update:value="searchReport"
        />
        <NInput
          v-model:value="search"
          :placeholder="t('admin.deviceReport.searchPlaceholder')"
          clearable
          style="width: 300px"
          data-testid="device-report-search"
          @keyup.enter="searchReport"
        />
        <NCheckbox
          v-model:checked="onlyNew"
          data-testid="device-report-only-new"
          @update:checked="searchReport"
        >
          {{ t('admin.deviceReport.onlyNew') }}
        </NCheckbox>
        <NButton
          type="primary"
          @click="searchReport"
        >
          {{ t('admin.deviceReport.search') }}
        </NButton>
      </div>
    </NCard>

    <NSpin :show="loading">
      <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div
          v-for="card in summaryCards"
          :key="card.key"
          class="na-item rounded-lg border px-4 py-3"
          :data-testid="`device-report-card-${card.key}`"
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
        :title="t('admin.deviceReport.devices')"
      >
        <NDataTable
          :columns="columns"
          :data="report?.rows ?? []"
          :row-key="(row: DeviceReportRow) => row.deviceId"
          :bordered="false"
          :scroll-x="1300"
          size="small"
        />
        <div
          v-if="(report?.total ?? 0) > LIMIT"
          class="mt-4 flex justify-end"
        >
          <NPagination
            v-model:page="page"
            :page-count="Math.ceil((report?.total ?? 0) / LIMIT)"
            :page-slot="5"
            @update:page="load"
          />
        </div>
      </NCard>
    </NSpin>
  </div>
</template>
