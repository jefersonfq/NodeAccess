<script setup lang="ts">
import type { VNodeChild } from 'vue'
import { ref, onMounted, onUnmounted, h, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NDataTable, NButton, NAlert, NModal, NForm, NSpin,
  NFormItem, NInput, NPagination, NSelect, NText, NDrawer, NDrawerContent,
  NEmpty, NTag, useMessage, useDialog,
} from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import type { GroupPublic, CreateGroupDto } from '@nodeaccess/shared'
import { groupService, type GroupInventoryAclEntry } from '@/services/group.service'
import SkeletonTable from '@/components/SkeletonTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import HelpButton from '@/components/ui/HelpButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import RowMenu from '@/components/ui/RowMenu.vue'
import type { RowAction } from '@/components/ui/row-menu'

const { t } = useI18n()

const msg    = useMessage()
const dialog = useDialog()

const groups  = ref<GroupPublic[]>([])
const loading = ref(false)
const error   = ref<string | null>(null)
const total   = ref(0)
const page    = ref(1)
const limit   = ref(20)
const search  = ref('')

const showModal    = ref(false)
const modalLoading = ref(false)
const editingId    = ref<number | null>(null)
const accessDrawerGroup = ref<GroupPublic | null>(null)
const accessLoading = ref(false)
const accessError = ref('')
const accessEntries = ref<GroupInventoryAclEntry[]>([])
const form = ref<CreateGroupDto>({ name: '', description: '' })
let searchTimer: ReturnType<typeof setTimeout> | null = null

const hasSearch = computed(() => search.value.trim().length > 0)
const visibleRangeStart = computed(() => total.value === 0 ? 0 : ((page.value - 1) * limit.value) + 1)
const visibleRangeEnd = computed(() => Math.min(page.value * limit.value, total.value))
const pageSizeOptions = [
  { label: '20 / pág', value: 20 },
  { label: '40 / pág', value: 40 },
  { label: '80 / pág', value: 80 },
]
const helpScenarios = computed(() => ['noc', 'dba', 'support'])
const helpSteps = computed(() => ['createGroup', 'addUsers', 'grantAcl'])
const helpRules = computed(() => ['notFolder', 'multipleFolders', 'bastion'])

const groupActions = computed<RowAction[]>(() => [
  { key: 'access', label: t('admin.groups.actions.access') },
  { key: 'edit', label: t('admin.groups.actions.edit') },
  { key: 'delete', label: t('admin.groups.actions.delete'), danger: true },
])

function onGroupAction(key: string, group: GroupPublic): void {
  if (key === 'access') void openAccessDrawer(group)
  else if (key === 'edit') openEdit(group)
  else if (key === 'delete') void remove(group)
}

const columns = computed<DataTableColumns<GroupPublic>>(() => [
  { title: t('admin.groups.columns.name'),        key: 'name' },
  { title: t('admin.groups.columns.description'), key: 'description', render: (r): VNodeChild => r.description ?? '—' },
  {
    title: '', key: 'actions',
    align: 'right',
    width: 80,
    render: (row): VNodeChild => h(RowMenu, { name: row.name, actions: groupActions.value, onSelect: (key: string) => onGroupAction(key, row) }),
  },
])

async function load(): Promise<void> {
  loading.value = true
  error.value   = null
  try {
    const { data } = await groupService.listPaginated({
      page:   page.value,
      limit:  limit.value,
      search: search.value.trim() || undefined,
    })
    groups.value = data.data
    total.value  = data.total
    page.value   = data.page
    limit.value  = data.limit
  } catch {
    error.value = t('admin.groups.messages.loadError')
  } finally {
    loading.value = false
  }
}

onMounted(load)
onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void load()
  }, 300)
})

function onPageChange(nextPage: number): void {
  page.value = nextPage
  void load()
}

function onPageSizeChange(nextLimit: number): void {
  limit.value = nextLimit
  page.value = 1
  void load()
}

function openCreate(): void {
  editingId.value = null
  form.value      = { name: '', description: '' }
  showModal.value = true
}

function openEdit(group: GroupPublic): void {
  editingId.value      = group.id
  form.value.name        = group.name
  form.value.description = group.description ?? ''
  showModal.value      = true
}

function permissionLabels(entry: GroupInventoryAclEntry): string[] {
  return [
    entry.permissions.view && t('hosts.inventoryAcl.view'),
    entry.permissions.connect && t('hosts.inventoryAcl.connect'),
    entry.permissions.edit && t('hosts.inventoryAcl.edit'),
    entry.permissions.admin && t('hosts.inventoryAcl.admin'),
  ].filter((label): label is string => typeof label === 'string')
}

async function openAccessDrawer(group: GroupPublic): Promise<void> {
  accessDrawerGroup.value = group
  accessLoading.value = true
  accessError.value = ''
  accessEntries.value = []
  try {
    const { data } = await groupService.listInventoryAcl(group.id)
    accessEntries.value = data
  } catch {
    accessError.value = t('admin.groups.access.loadError')
  } finally {
    accessLoading.value = false
  }
}

function closeAccessDrawer(): void {
  accessDrawerGroup.value = null
  accessEntries.value = []
  accessError.value = ''
}

async function save(): Promise<void> {
  modalLoading.value = true
  try {
    if (editingId.value) {
      await groupService.update(editingId.value, form.value)
      msg.success(t('admin.groups.messages.updated'))
    } else {
      await groupService.create(form.value)
      msg.success(t('admin.groups.messages.created'))
    }
    showModal.value = false
    page.value = 1
    await load()
  } catch (err: unknown) {
    const e = err as { response?: { data?: { message?: string } } }
    msg.error(e.response?.data?.message ?? t('admin.groups.messages.saveError'))
  } finally {
    modalLoading.value = false
  }
}

function remove(group: GroupPublic): void {
  dialog.warning({
    title:        t('admin.groups.deleteDialog.title', { name: group.name }),
    content:      t('admin.groups.deleteDialog.content'),
    positiveText: t('admin.groups.deleteDialog.confirm'),
    negativeText: t('admin.groups.deleteDialog.cancel'),
    onPositiveClick: async () => {
      try {
        await groupService.delete(group.id)
        msg.success(t('admin.groups.messages.deleted'))
        if (groups.value.length === 1 && page.value > 1) page.value -= 1
        await load()
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } }
        msg.error(e.response?.data?.message ?? t('admin.groups.messages.deleteError'))
      }
    },
  })
}
</script>

<template>
  <div class="p-6 max-w-5xl">
    <PageHeader
      :title="$t('admin.groups.title')"
      :description="$t('admin.groups.subtitle')"
    >
      <template #help>
        <HelpButton :title="$t('admin.groups.help.title')">
          <div class="space-y-4">
            <p class="text-sm text-gray-400">
              {{ $t('admin.groups.help.description') }}
            </p>

            <!-- Cenários práticos -->
            <div>
              <p class="text-xs font-semibold text-gray-300 mb-2">
                {{ $t('admin.groups.help.scenariosTitle') }}
              </p>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div
                  v-for="scenario in helpScenarios"
                  :key="scenario"
                  class="na-code rounded-lg border p-3 space-y-1.5"
                >
                  <div class="flex items-center gap-2">
                    <svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      fill="none"
                      stroke="#60a5fa"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      class="shrink-0"
                    >
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle
                        cx="9"
                        cy="7"
                        r="4"
                      /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                    <p class="text-xs font-medium text-gray-200">
                      {{ $t(`admin.groups.help.scenarios.${scenario}.title`) }}
                    </p>
                  </div>
                  <p class="text-[11px] text-gray-500 leading-relaxed">
                    {{ $t(`admin.groups.help.scenarios.${scenario}.description`) }}
                  </p>
                </div>
              </div>
            </div>

            <!-- Como funciona -->
            <div class="na-code rounded-lg p-4 space-y-2">
              <p class="text-xs font-semibold text-gray-300 mb-1">
                {{ $t('admin.groups.help.flowTitle') }}
              </p>
              <div
                v-for="(step, i) in helpSteps"
                :key="step"
                class="flex items-start gap-3 text-xs text-gray-400"
              >
                <span class="shrink-0 w-5 h-5 rounded-full bg-blue-900 text-blue-300 flex items-center justify-center text-[10px] font-bold mt-0.5">{{ i + 1 }}</span>
                <p>{{ $t(`admin.groups.help.steps.${step}`) }}</p>
              </div>
            </div>

            <!-- Comportamentos -->
            <div class="na-code rounded-lg px-4 py-3 space-y-1 text-xs text-gray-500">
              <p class="font-medium text-gray-400">
                {{ $t('admin.groups.help.rulesTitle') }}
              </p>
              <p
                v-for="rule in helpRules"
                :key="rule"
              >
                {{ $t(`admin.groups.help.rules.${rule}`) }}
              </p>
              <p>{{ $t('admin.groups.activeHostsHint') }}</p>
            </div>
          </div>
        </HelpButton>
      </template>
      <template #actions>
        <NButton
          type="primary"
          @click="openCreate"
        >
          {{ $t('admin.groups.newGroup') }}
        </NButton>
      </template>
    </PageHeader>

    <NAlert
      v-if="error"
      type="error"
      class="mb-4"
      :title="error"
    >
      <NButton
        size="small"
        @click="load"
      >
        {{ $t('common.retry') }}
      </NButton>
    </NAlert>

    <NInput
      v-if="total > 0 || hasSearch"
      v-model:value="search"
      clearable
      class="mb-4 max-w-md"
      :placeholder="$t('admin.groups.searchPlaceholder')"
      :aria-label="$t('admin.groups.searchPlaceholder')"
    />

    <SkeletonTable
      v-if="loading && groups.length === 0"
      :rows="4"
      :columns="3"
    />
    <NSpin
      v-else
      :show="loading"
    >
      <NDataTable
        :columns="columns"
        :data="groups"
        :row-key="(r) => r.id"
        :bordered="false"
      >
        <template
          v-if="!loading && !error && groups.length === 0"
          #empty
        >
          <EmptyState
            v-if="hasSearch"
            :title="$t('admin.groups.emptySearch')"
          />
          <EmptyState
            v-else
            :title="$t('admin.groups.emptyTitle')"
            :description="$t('admin.groups.emptyDesc')"
          >
            <NButton
              type="primary"
              @click="openCreate"
            >
              {{ $t('admin.groups.createFirst') }}
            </NButton>
          </EmptyState>
        </template>
      </NDataTable>
    </NSpin>

    <div
      v-if="total > pageSizeOptions[0].value"
      class="mt-4 flex flex-wrap items-center justify-between gap-3"
    >
      <NText
        depth="3"
        class="text-xs"
      >
        {{ $t('admin.groups.showingRange', { start: visibleRangeStart, end: visibleRangeEnd, total }) }}
      </NText>
      <div class="flex items-center gap-3">
        <NSelect
          :value="limit"
          size="small"
          style="width: 110px"
          :options="pageSizeOptions"
          @update:value="onPageSizeChange"
        />
        <NPagination
          :page="page"
          :page-size="limit"
          :item-count="total"
          size="small"
          @update:page="onPageChange"
        />
      </div>
    </div>

    <NModal
      v-model:show="showModal"
      preset="card"
      :title="editingId ? $t('admin.groups.modal.editTitle') : $t('admin.groups.modal.createTitle')"
      style="width: 420px"
    >
      <NForm @submit.prevent="save">
        <NFormItem :label="$t('admin.groups.modal.nameLabel')">
          <NInput v-model:value="form.name" />
        </NFormItem>
        <NFormItem :label="$t('admin.groups.modal.descriptionLabel')">
          <NInput
            v-model:value="form.description"
            type="textarea"
            :rows="2"
          />
        </NFormItem>
        <NButton
          type="primary"
          :loading="modalLoading"
          @click="save"
        >
          {{ editingId ? $t('admin.groups.modal.save') : $t('admin.groups.modal.create') }}
        </NButton>
      </NForm>
    </NModal>

    <NDrawer
      :show="accessDrawerGroup !== null"
      width="min(720px, 100vw)"
      placement="right"
      @update:show="(value) => { if (!value) closeAccessDrawer() }"
    >
      <NDrawerContent
        :title="$t('admin.groups.access.title', { name: accessDrawerGroup?.name ?? '' })"
        closable
      >
        <NSpin :show="accessLoading">
          <NAlert
            v-if="accessError"
            type="error"
            class="mb-4"
          >
            {{ accessError }}
          </NAlert>
          <NAlert
            v-else
            type="info"
            :show-icon="false"
            class="mb-4"
          >
            {{ $t('admin.groups.access.description') }}
          </NAlert>

          <NEmpty
            v-if="!accessLoading && !accessError && accessEntries.length === 0"
            :description="$t('admin.groups.access.empty')"
          />

          <div
            v-else
            class="space-y-3"
          >
            <div
              v-for="entry in accessEntries"
              :key="entry.aclEntryId"
              class="rounded-lg border border-gray-800 bg-[#111113] p-3"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <NTag
                      size="small"
                      :type="entry.inventoryNodeType === 'HOST' ? 'warning' : 'info'"
                    >
                      {{ entry.inventoryNodeType === 'ROOT' ? $t('hosts.inventoryFolders.root') : entry.inventoryNodeType }}
                    </NTag>
                    <span class="truncate text-sm font-semibold text-white">
                      {{ entry.inventoryNodeType === 'ROOT' ? $t('hosts.inventoryFolders.root') : entry.inventoryNodeName }}
                    </span>
                  </div>
                  <div class="mt-1 text-xs text-gray-500">
                    {{ $t('admin.groups.access.hostImpact', { count: entry.hostCount }) }}
                    <span v-if="entry.inheritToChildren"> · {{ $t('admin.groups.access.inherited') }}</span>
                  </div>
                </div>
                <div class="flex flex-wrap justify-end gap-1">
                  <NTag
                    v-for="label in permissionLabels(entry)"
                    :key="label"
                    size="small"
                    type="success"
                  >
                    {{ label }}
                  </NTag>
                </div>
              </div>
            </div>
          </div>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
  </div>
</template>
