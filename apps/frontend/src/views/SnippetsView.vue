<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import {
  NAlert, NButton, NDropdown, NInput, NSelect, NSpin, NModal, NTag, NTooltip, useDialog, useMessage,
} from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import {
  snippetService,
  snippetGroupService,
  groupSnippets,
  hasGroupScopeMismatch,
  deserializeSnippetCommand,
  snippetPreview as formatSnippetPreview,
  getSnippetExecutionSecretAliases,
  getSnippetSensitivePatternKeys,
  serializeSnippetForm,
  toSnippetFormData,
  type Snippet,
  type SnippetGroup,
  type SnippetFormData,
} from '@/services/snippet.service'
import SnippetTransfer from '@/components/snippets/SnippetTransfer.vue'
import SnippetCommandEditor from '@/components/snippets/SnippetCommandEditor.vue'
import { validateSnippetForm } from '@/services/snippet-form.service'
import { useSnippetDraft } from '@/composables/useSnippetDraft'
import { snippetCopyText } from '@/services/snippet.service'
import { useSnippetLibrary } from '@/composables/useSnippetLibrary'
import { useAuthStore } from '@/stores/auth'
import { secretService } from '@/services/secret.service'
import {
  getSnippetSecretAliasStatuses,
  hasMissingSecretAliases,
} from '@/services/snippet-secret-validation.service'
import type { SecretPublic } from '@nodeaccess/shared'
import { featuresService } from '@/services/features.service'
import { snippetPageView, setSnippetPageView } from '@/services/snippet-view-preferences.service'
import SnippetHelp from '@/components/snippets/SnippetHelp.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadProblem from '@/components/ui/LoadProblem.vue'
import { useLoadState } from '@/composables/useLoadState'
import { actionErrorKey } from '@/services/action-error'
import HelpButton from '@/components/ui/HelpButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import RowMenu from '@/components/ui/RowMenu.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { rowMenuOptions, type RowAction } from '@/components/ui/row-menu'
import SnippetCard from '@/components/snippets/SnippetCard.vue'
import type { SnippetCardMeta } from '@/components/snippets/snippet-card-meta'

const i18n = useI18n()
const { t } = i18n
const auth    = useAuthStore()
const library = useSnippetLibrary()
const libraryMode = ref('all')
const message = useMessage()
const dialog = useDialog()
const router  = useRouter()

// ── View mode: synced with account preferences ────────────────────────────────

const viewMode = snippetPageView
function setViewMode(mode: 'flat' | 'grouped'): void { setSnippetPageView(mode) }

// ── State ─────────────────────────────────────────────────────────────────────

const snippets         = ref<Snippet[]>([])
const groups           = ref<SnippetGroup[]>([])
const secrets          = ref<SecretPublic[]>([])
const { failed: loadError, loadedAt, succeed, fail } = useLoadState(() => load())
const partialError = ref(false)
const formError = ref('')
const loading          = ref(false)
const secretsLoading   = ref(false)
const secretsLoaded    = ref(false)
const snippetsLicensed = ref(true)
const search           = ref('')
const scopeFilter      = ref<'ALL' | 'PERSONAL' | 'TEAM'>('ALL')
const kindFilter       = ref<'ALL' | 'COMMAND' | 'SEQUENCE' | 'EXPECT_SEND' | 'MACRO'>('ALL')
const groupFilter      = ref<number | 'ALL' | 'NONE'>('ALL')
const secretFilter     = ref<'ALL' | 'WITH_SECRET' | 'WITHOUT_SECRET'>('ALL')
const showFilters      = ref(false)
const transfer         = ref<InstanceType<typeof SnippetTransfer> | null>(null)

// Snippet modal
const showModal = ref(false)
const editId    = ref<number | null>(null)
const saving    = ref(false)
const form      = ref<SnippetFormData>(toSnippetFormData())
const showSnippetTemplates = ref(false)
const showSecretCatalog = ref(false)
const secretCatalogSearch = ref('')

watch(form, () => { formError.value = '' }, {deep:true})
const { canDiscard, restored } = useSnippetDraft(form, showModal, editId, 'save', () => t('snippets.macro.discard'))
function closeForm(): void { if (canDiscard()) showModal.value = false }
onBeforeRouteLeave(() => !showModal.value || canDiscard())

// Collapsed groups in grouped view
const collapsedGroups = ref<Set<number | null>>(new Set())
function toggleCollapse(groupId: number | null): void {
  if (collapsedGroups.value.has(groupId)) {
    collapsedGroups.value.delete(groupId)
  } else {
    collapsedGroups.value.add(groupId)
  }
  collapsedGroups.value = new Set(collapsedGroups.value)
}

// Group modal
const showGroupModal = ref(false)
const editGroupId    = ref<number | null>(null)
const savingGroup    = ref(false)
const groupForm      = ref<{ name: string; description: string; scope: 'PERSONAL' | 'TEAM' }>({ name: '', description: '', scope: 'PERSONAL' })

// ── Options ───────────────────────────────────────────────────────────────────

const scopeOptions = computed(() => [
  { label: t('snippets.scopePersonal'), value: 'PERSONAL' },
  { label: t('snippets.scopeTeam'),     value: 'TEAM' },
])

const kindOptions = computed(() => [
  { label: t('snippets.kind.command'), value: 'COMMAND' },
  { label: t('snippets.kind.macro'), value: 'MACRO' },
  { type: 'group' as const, label: t('snippets.macro.legacyTypes'), key: 'legacy', children: [
    { label: t('snippets.kind.sequence'), value: 'SEQUENCE' },
    { label: t('snippets.kind.expectSend'), value: 'EXPECT_SEND' },
  ] },
])

const groupOptions = computed(() => [
  { label: t('snippets.groups.noGroup'), value: null as unknown as string },
  ...groups.value.map(g => ({
    label: g.scope === 'TEAM' ? `${g.name}  ·  ${t('snippets.scopeTeam')}` : g.name,
    value: g.id,
  })),
])

const filterGroupOptions = computed(() => [
  { label: t('common.all'), value: 'ALL' },
  { label: t('snippets.groups.noGroup'), value: 'NONE' },
  ...groups.value.map(g => ({
    label: g.scope === 'TEAM' ? `${g.name}  ·  ${t('snippets.scopeTeam')}` : g.name,
    value: g.id,
  })),
])

const kindFilterOptions = computed(() => [
  { label: t('common.all'), value: 'ALL' },
  { label: t('snippets.kind.macro'), value: 'MACRO' },
  { label: t('snippets.kind.command'), value: 'COMMAND' },
  { label: t('snippets.kind.sequence'), value: 'SEQUENCE' },
  { label: t('snippets.kind.expectSend'), value: 'EXPECT_SEND' },
])

const secretFilterOptions = computed(() => [
  { label: t('common.all'), value: 'ALL' },
  { label: t('snippetsPage.filters.withSecret'), value: 'WITH_SECRET' },
  { label: t('snippetsPage.filters.withoutSecret'), value: 'WITHOUT_SECRET' },
])

const snippetTemplates = computed(() => [
  {
    key: 'disk',
    label: t('snippetsPage.templates.disk.label'),
    description: t('snippetsPage.templates.disk.description'),
    kind: 'COMMAND' as const,
    name: t('snippetsPage.templates.disk.label'),
    command: 'df -h',
  },
  {
    key: 'memory',
    label: t('snippetsPage.templates.memory.label'),
    description: t('snippetsPage.templates.memory.description'),
    kind: 'COMMAND' as const,
    name: t('snippetsPage.templates.memory.label'),
    command: 'free -m',
  },
  {
    key: 'logs',
    label: t('snippetsPage.templates.logs.label'),
    description: t('snippetsPage.templates.logs.description'),
    kind: 'COMMAND' as const,
    name: t('snippetsPage.templates.logs.label'),
    command: 'journalctl -u nginx -n 100 --no-pager',
  },
  {
    key: 'diagnostic',
    label: t('snippetsPage.templates.diagnostic.label'),
    description: t('snippetsPage.templates.diagnostic.description'),
    kind: 'SEQUENCE' as const,
    name: t('snippetsPage.templates.diagnostic.label'),
    stepsText: 'hostname\nuptime\ndf -h\nfree -m',
  },
  {
    key: 'serviceCheck',
    label: t('snippetsPage.templates.serviceCheck.label'),
    description: t('snippetsPage.templates.serviceCheck.description'),
    kind: 'SEQUENCE' as const,
    name: t('snippetsPage.templates.serviceCheck.label'),
    stepsText: 'systemctl status nginx --no-pager\njournalctl -u nginx -n 50 --no-pager',
  },
  {
    key: 'password',
    label: t('snippetsPage.templates.password.label'),
    description: t('snippetsPage.templates.password.description'),
    kind: 'EXPECT_SEND' as const,
    name: t('snippetsPage.templates.password.label'),
    expectSendText: 'Password: => {{secret:ssh-password}}',
  },
  {
    key: 'otp',
    label: t('snippetsPage.templates.otp.label'),
    description: t('snippetsPage.templates.otp.description'),
    kind: 'EXPECT_SEND' as const,
    name: t('snippetsPage.templates.otp.label'),
    expectSendText: 'OTP: => {{secret:otp-code}}',
  },
  {
    key: 'confirmYes',
    label: t('snippetsPage.templates.confirmYes.label'),
    description: t('snippetsPage.templates.confirmYes.description'),
    kind: 'EXPECT_SEND' as const,
    name: t('snippetsPage.templates.confirmYes.label'),
    expectSendText: 'Are you sure you want to continue connecting => yes',
  },
])

const currentSnippetTemplates = computed(() =>
  snippetTemplates.value.filter(template => template.kind === form.value.kind),
)

// ── Load ──────────────────────────────────────────────────────────────────────

async function load(): Promise<void> {
  loading.value = true
  partialError.value = false
  try {
    const [features, { data: sRows }, { data: gRows }] = await Promise.all([
      featuresService.get(),
      snippetService.list(),
      snippetGroupService.list().catch(() => { partialError.value = true; return { data: [] as SnippetGroup[] } }),
    ])
    snippetsLicensed.value = features.snippetsLicensed
    if (!snippetsLicensed.value) {
      snippets.value = []
      groups.value   = []
      secrets.value  = []
      succeed()
      return
    }
    snippets.value = sRows
    groups.value   = gRows
    succeed()
    void loadSecrets()
  } catch { fail() } finally {
    loading.value = false
  }
}

async function loadSecrets(force = false): Promise<void> {
  if (!snippetsLicensed.value || secretsLoading.value || (secretsLoaded.value && !force)) return
  secretsLoading.value = true
  try {
    const { data } = await secretService.list(false)
    secrets.value = data
    secretsLoaded.value = true
  } catch {
    secrets.value = []
    secretsLoaded.value = false
    partialError.value = true
  } finally {
    secretsLoading.value = false
  }
}

onMounted(load)

// ── Filter ────────────────────────────────────────────────────────────────────

const snippetMetaById = computed(() => {
  const map = new Map<number, SnippetCardMeta & { searchText: string }>()
  for (const snippet of snippets.value) {
    const parsed = deserializeSnippetCommand(snippet.command)
    const preview = formatSnippetPreview(parsed, type => t('snippets.macro.' + type))
    const secretAliases = getSnippetExecutionSecretAliases(parsed)
    const stepCount = parsed.kind === 'SEQUENCE'
      ? parsed.steps.length
      : parsed.kind === 'EXPECT_SEND'
        ? parsed.expectSteps.length
        : parsed.actions?.length ?? 1
    map.set(snippet.id, {
      kind: parsed.kind,
      preview,
      secretAliases,
      stepCount,
      searchText: [
        snippet.name,
        preview,
        snippet.description ?? '',
        snippet.group?.name ?? '',
        ...secretAliases,
      ].join(' ').toLowerCase(),
    })
  }
  return map
})

function snippetMeta(snippet: Snippet): (SnippetCardMeta & { searchText: string }) | undefined {
  return snippetMetaById.value.get(snippet.id)
}

const filtered = computed(() => {
  let list = snippets.value
  if (scopeFilter.value !== 'ALL') list = list.filter(s => s.scope === scopeFilter.value)
  if (kindFilter.value !== 'ALL') list = list.filter(s => snippetMeta(s)?.kind === kindFilter.value)
  if (groupFilter.value === 'NONE') list = list.filter(s => s.groupId == null)
  else if (groupFilter.value !== 'ALL') list = list.filter(s => s.groupId === groupFilter.value)
  if (secretFilter.value === 'WITH_SECRET') list = list.filter(s => (snippetMeta(s)?.secretAliases.length ?? 0) > 0)
  if (secretFilter.value === 'WITHOUT_SECRET') list = list.filter(s => (snippetMeta(s)?.secretAliases.length ?? 0) === 0)
  const q = search.value.toLowerCase()
  if (q) list = list.filter(s => snippetMeta(s)?.searchText.includes(q))
  return library.select(list, libraryMode.value)
})

const groupedBuckets = computed(() => groupSnippets(filtered.value, groups.value))
const personalCount  = computed(() => snippets.value.filter(s => s.scope === 'PERSONAL').length)
const teamCount      = computed(() => snippets.value.filter(s => s.scope === 'TEAM').length)
const activeFilterCount = computed(() =>
  (scopeFilter.value !== 'ALL' ? 1 : 0) +
  (kindFilter.value !== 'ALL' ? 1 : 0) +
  (groupFilter.value !== 'ALL' ? 1 : 0) +
  (secretFilter.value !== 'ALL' ? 1 : 0),
)
const isNarrowed = computed(() => activeFilterCount.value > 0 || !!search.value.trim() || libraryMode.value !== 'all')
const libraryOptions = computed(() => [
  { value: 'all', label: t('common.all') },
  { value: 'favorites', label: t('snippetsPage.favorites') },
  { value: 'recent', label: t('snippetsPage.recent') },
])
const scopeFilterOptions = computed(() => [
  { value: 'ALL', label: t('common.all') },
  { value: 'PERSONAL', label: `${t('snippets.scopePersonal')} (${personalCount.value})` },
  { value: 'TEAM', label: `${t('snippets.scopeTeam')} (${teamCount.value})` },
])
const moreOptions = computed(() => rowMenuOptions([
  { key: 'group', label: t('snippets.groups.new') },
  { key: 'import', label: t('snippets.macro.import') },
  { key: 'export', label: t('snippets.macro.export'), disabled: filtered.value.length === 0 },
]))
function runMore(key: string): void {
  if (key === 'group') openCreateGroup()
  else if (key === 'import') transfer.value?.pick()
  else transfer.value?.download()
}
function groupActions(): RowAction[] {
  return [{ key: 'edit', label: t('common.edit') }, { key: 'delete', label: t('common.delete'), danger: true }]
}
function runGroupAction(key: string, group: SnippetGroup): void {
  if (key === 'edit') openEditGroup(group)
  else removeGroup(group)
}

// ── Form computed ─────────────────────────────────────────────────────────────

const formSecretAliases = computed(() => {
  const dto = serializeSnippetForm(form.value)
  return getSnippetExecutionSecretAliases(deserializeSnippetCommand(dto.command))
})
const formSecretAliasStatuses     = computed(() => getSnippetSecretAliasStatuses(formSecretAliases.value, secrets.value))
const formHasMissingSecretAliases = computed(() => hasMissingSecretAliases(formSecretAliasStatuses.value))
const formSensitivePatternKeys    = computed(() => {
  const dto = serializeSnippetForm(form.value)
  return getSnippetSensitivePatternKeys(deserializeSnippetCommand(dto.command))
})
const activeSecrets = computed(() => secrets.value.filter(secret => !secret.revokedAt))
const filteredActiveSecrets = computed(() => {
  const query = secretCatalogSearch.value.trim().toLowerCase()
  if (!query) return activeSecrets.value
  return activeSecrets.value.filter(secret =>
    secret.alias.toLowerCase().includes(query)
    || (secret.description ?? '').toLowerCase().includes(query)
    || secret.scope.toLowerCase().includes(query),
  )
})
const snippetFormPreview = computed(() => {
  const dto = serializeSnippetForm(form.value)
  const parsed = deserializeSnippetCommand(dto.command)
  return formatSnippetPreview(parsed, type => t('snippets.macro.' + type))
})
const hasSnippetFormPreview = computed(() => snippetFormPreview.value.trim().length > 0)
const selectedGroupScope = computed<'PERSONAL' | 'TEAM' | null>(() =>
  form.value.groupId == null ? null : (groups.value.find(g => g.id === form.value.groupId)?.scope ?? null),
)
const showScopeMismatch = computed(() => hasGroupScopeMismatch(form.value.scope, selectedGroupScope.value))

// ── Snippet CRUD ──────────────────────────────────────────────────────────────

function openCreate(): void {
  formError.value = ''
  if (!snippetsLicensed.value) return
  void loadSecrets()
  editId.value = null; form.value = toSnippetFormData(); showSnippetTemplates.value = false; showSecretCatalog.value = false; secretCatalogSearch.value = ''; showModal.value = true
}
function openEdit(s: Snippet): void {
  formError.value = ''
  if (!snippetsLicensed.value) return
  void loadSecrets()
  editId.value = s.id; form.value = toSnippetFormData(s); showSnippetTemplates.value = false; showSecretCatalog.value = false; secretCatalogSearch.value = ''; showModal.value = true
}

function applyTemplate(template: (typeof snippetTemplates.value)[number]): void {
  form.value.name = template.name
  form.value.kind = template.kind
  form.value.description = template.description
  if (template.kind === 'SEQUENCE') {
    form.value.command = ''
    form.value.expectSendText = ''
    form.value.stepsText = template.stepsText
  } else if (template.kind === 'EXPECT_SEND') {
    form.value.command = ''
    form.value.stepsText = ''
    form.value.expectSendText = template.expectSendText
  } else {
    form.value.command = template.command
    form.value.stepsText = ''
    form.value.expectSendText = ''
  }
}

async function save(): Promise<void> {
  if (saving.value) return
  if (!snippetsLicensed.value) return
  formError.value = ''
  const snapshot = JSON.parse(JSON.stringify(form.value)) as SnippetFormData
  saving.value = true
  try {
    const invalid = await validateSnippetForm(snapshot)
    if (invalid) { formError.value = t(invalid); return }
    if (JSON.stringify(snapshot) !== JSON.stringify(form.value)) { formError.value = t('snippets.macro.formChanged'); return }
    const dto = serializeSnippetForm(snapshot)
    if (editId.value !== null) {
      await snippetService.update(editId.value, dto)
      message.success(t('snippets.updated'))
    } else {
      await snippetService.create(dto)
      message.success(t('snippets.created'))
    }
    showModal.value = false
    await load()
  } catch (error) { reportFailure(error, 'snippets.saveError') }
  finally { saving.value = false }
}

function reportFailure(error: unknown, fallback: string): void { message.error(t(actionErrorKey(error) ?? fallback)) }

function confirmDelete(content: string, onPositiveClick: () => Promise<void>): void {
  dialog.warning({ title: t('snippetsPage.confirmDelete'), content, positiveText: t('common.delete'), negativeText: t('common.cancel'), onPositiveClick })
}

function remove(s: Snippet): void {
  if (snippetsLicensed.value) confirmDelete(t('snippets.deleteConfirm', { name: s.name }), () => deleteSnippet(s))
}
async function deleteSnippet(s: Snippet): Promise<void> {
  try { await snippetService.remove(s.id); await load(); message.success(t('snippets.deleted')) }
  catch (error) { reportFailure(error, 'snippets.deleteError'); await load() }
}

function isOwner(s: Snippet): boolean { return s.createdBy.id === Number(auth.user?.id ?? -1) }

async function copySnippet(s: Snippet): Promise<void> {
  try { await navigator.clipboard.writeText(snippetCopyText(s)); message.success(t('snippetsPage.copied')) }
  catch { message.error(t('snippets.macro.copyError')) }
}

async function duplicateSnippet(s: Snippet): Promise<void> {
  if (!snippetsLicensed.value) return
  try {
    const dto = serializeSnippetForm(toSnippetFormData(s))
    await snippetService.create({
      ...dto,
      name: t('snippetsPage.copyName', { name: s.name }),
    })
    await load()
    message.success(t('snippetsPage.duplicated'))
  } catch (error) {
    reportFailure(error, 'snippets.saveError')
  }
}

function clearFilters(): void {
  libraryMode.value = 'all'
  search.value = ''
  scopeFilter.value = 'ALL'
  kindFilter.value = 'ALL'
  groupFilter.value = 'ALL'
  secretFilter.value = 'ALL'
}

// ── Group CRUD ────────────────────────────────────────────────────────────────

function openCreateGroup(): void {
  editGroupId.value = null
  groupForm.value   = { name: '', description: '', scope: 'PERSONAL' }
  showGroupModal.value = true
}
function openEditGroup(g: SnippetGroup): void {
  editGroupId.value = g.id
  groupForm.value   = { name: g.name, description: g.description ?? '', scope: g.scope }
  showGroupModal.value = true
}

async function saveGroup(): Promise<void> {
  if (savingGroup.value || !groupForm.value.name.trim()) return
  savingGroup.value = true
  try {
    const dto = { name: groupForm.value.name.trim(), description: groupForm.value.description.trim() || null, scope: groupForm.value.scope }
    if (editGroupId.value !== null) {
      await snippetGroupService.update(editGroupId.value, dto); message.success(t('snippets.groups.updated'))
    } else {
      await snippetGroupService.create(dto); message.success(t('snippets.groups.created'))
    }
    showGroupModal.value = false; await load()
  } catch (err: unknown) {
    if ((err as { response?: { data?: { code?: string } } })?.response?.data?.code === 'SNIPPET_GROUP_DUPLICATE') message.error(t('snippets.groups.duplicateError'))
    else reportFailure(err, 'snippets.groups.saveError')
  } finally { savingGroup.value = false }
}

function removeGroup(g: SnippetGroup): void {
  confirmDelete(t('snippets.groups.deleteConfirm', { name: g.name }), () => deleteGroup(g))
}
async function deleteGroup(g: SnippetGroup): Promise<void> {
  try { await snippetGroupService.remove(g.id); await load(); message.success(t('snippets.groups.deleted')) }
  catch (error) { reportFailure(error, 'snippets.groups.deleteError'); await load() }
}

function isGroupOwner(g: SnippetGroup): boolean { return g.createdById === Number(auth.user?.id ?? -1) }

// ── Helpers ───────────────────────────────────────────────────────────────────


function secretPlaceholder(alias: string): string {
  return `{{secret:${alias}}}`
}

function appendWithSeparator(current: string, value: string, separator: string): string {
  const trimmedRight = current.trimEnd()
  return trimmedRight ? `${trimmedRight}${separator}${value}` : value
}

function insertSecretPlaceholder(alias: string): void {
  const placeholder = secretPlaceholder(alias)
  if (form.value.kind === 'MACRO') { form.value.actions = [...(form.value.actions ?? []), {type:'send',text:placeholder,enter:true}]; return }
  if (form.value.kind === 'COMMAND') {
    form.value.command = appendWithSeparator(form.value.command, placeholder, ' ')
    return
  }
  if (form.value.kind === 'SEQUENCE') {
    form.value.stepsText = appendWithSeparator(form.value.stepsText, placeholder, '\n')
    return
  }
  form.value.expectSendText = appendWithSeparator(form.value.expectSendText, `Password: => ${placeholder}`, '\n')
}

async function copySecretPlaceholder(alias: string): Promise<void> {
  await navigator.clipboard.writeText(secretPlaceholder(alias))
  message.success(t('snippets.secretVariableCopied'))
}
</script>

<template>
  <div>
    <div class="p-4 sm:p-6">
      <div class="max-w-7xl space-y-4">
        <PageHeader
          :title="$t('snippetsPage.title')"
          :description="$t('snippetsPage.subtitle')"
        >
          <template #help>
            <HelpButton :title="$t('snippetsPage.help.title')">
              <SnippetHelp />
            </HelpButton>
          </template>
          <template
            v-if="snippetsLicensed"
            #actions
          >
            <NDropdown
              trigger="click"
              placement="bottom-end"
              :options="moreOptions"
              @select="runMore"
            >
              <NButton data-snippets-more>
                {{ $t('snippetsPage.more') }}
              </NButton>
            </NDropdown>
            <NButton
              type="primary"
              data-snippets-new
              @click="openCreate"
            >
              {{ $t('snippetsPage.createTitle') }}
            </NButton>
          </template>
        </PageHeader>
        <NAlert
          v-if="!snippetsLicensed"
          type="warning"
          :show-icon="true"
          style="border-radius:12px;"
        >
          <template #header>
            {{ $t('snippetsPage.license.title') }}
          </template>
          {{ $t('snippetsPage.license.description') }}
        </NAlert>

        <SnippetTransfer
          v-if="snippetsLicensed"
          ref="transfer"
          :snippets="filtered"
          @imported="load"
        />
        <div
          v-if="snippetsLicensed && (snippets.length > 0 || isNarrowed)"
          class="snippet-filter-panel"
        >
          <div class="snippet-filter-row">
            <NInput
              v-model:value="search"
              :input-props="{ 'aria-label': $t('snippets.search') }"
              :placeholder="$t('snippets.search')"
              clearable
              class="snippet-search"
            />
            <SegmentedControl
              v-model="libraryMode"
              :options="libraryOptions"
              :label="$t('snippetsPage.show')"
            />
            <NButton
              quaternary
              :aria-expanded="showFilters"
              data-snippet-filters
              @click="showFilters = !showFilters"
            >
              {{ activeFilterCount > 0 ? $t('snippetsPage.filters.active', { count: activeFilterCount }) : $t('snippetsPage.filters.title') }}
            </NButton>
            <!-- View mode toggle -->
            <div
              class="snippet-switch"
              role="group"
              :aria-label="$t('snippets.groups.viewMode')"
            >
              <NTooltip trigger="hover">
                <template #trigger>
                  <button
                    :aria-label="$t('snippets.groups.viewFlat')"
                    :aria-pressed="viewMode === 'flat'"
                    data-snippet-view="flat"
                    @click="setViewMode('flat')"
                  >
                    ≡
                  </button>
                </template>
                {{ $t('snippets.groups.viewFlat') }}
              </NTooltip>
              <NTooltip trigger="hover">
                <template #trigger>
                  <button
                    :aria-label="$t('snippets.groups.viewGrouped')"
                    :aria-pressed="viewMode === 'grouped'"
                    data-snippet-view="grouped"
                    @click="setViewMode('grouped')"
                  >
                    ⊞
                  </button>
                </template>
                {{ $t('snippets.groups.viewGrouped') }}
              </NTooltip>
            </div>
          </div>

          <div
            v-if="showFilters"
            class="snippet-filter-row"
          >
            <div class="snippet-filter-field">
              <label for="snippet-scope-filter"><span>{{ $t('snippetsPage.scope') }}</span></label>
              <NSelect
                v-model:value="scopeFilter"
                filterable
                :input-props="{ id: 'snippet-scope-filter', 'aria-label': $t('snippetsPage.scope') }"
                :options="scopeFilterOptions"
                size="small"
              />
            </div>
            <div class="snippet-filter-field">
              <label for="snippet-kind-filter"><span>{{ $t('snippets.kind.label') }}</span></label>
              <NSelect
                v-model:value="kindFilter"
                filterable
                :input-props="{ id: 'snippet-kind-filter', 'aria-label': $t('snippets.kind.label') }"
                :options="kindFilterOptions"
                size="small"
              />
            </div>
            <div class="snippet-filter-field">
              <label for="snippet-group-filter"><span>{{ $t('snippets.groups.label') }}</span></label>
              <NSelect
                v-model:value="groupFilter"
                filterable
                :input-props="{ id: 'snippet-group-filter', 'aria-label': $t('snippets.groups.label') }"
                :options="filterGroupOptions"
                size="small"
              />
            </div>
            <div class="snippet-filter-field">
              <label for="snippet-secret-filter"><span>{{ $t('snippetsPage.filters.secrets') }}</span></label>
              <NSelect
                v-model:value="secretFilter"
                filterable
                :input-props="{ id: 'snippet-secret-filter', 'aria-label': $t('snippetsPage.filters.secrets') }"
                :options="secretFilterOptions"
                size="small"
              />
            </div>
            <NButton
              v-if="activeFilterCount > 0"
              size="small"
              quaternary
              @click="clearFilters"
            >
              {{ $t('snippetsPage.filters.clear') }}
            </NButton>
          </div>
        </div>

        <NAlert
          v-if="partialError"
          type="warning"
        >
          {{ t('snippets.macro.partialError') }} <NButton @click="load">
            {{ t('snippets.macro.retry') }}
          </NButton>
        </NAlert>
        <LoadProblem
          v-if="loadError"
          :loaded-at="loadedAt"
          :loading="loading"
          @retry="load"
        />
        <!-- List -->
        <div v-if="loadedAt || !loadError">
          <NSpin
            v-if="!loadedAt"
            class="flex justify-center py-12"
          />
          <EmptyState
            v-else-if="snippetsLicensed && filtered.length === 0"
            :title="isNarrowed ? $t('snippets.noResults') : $t('snippetsPage.emptyTitle')"
            :description="isNarrowed ? $t('snippetsPage.noResultsHint') : $t('snippetsPage.emptyHint')"
          >
            <NButton
              v-if="isNarrowed"
              @click="clearFilters"
            >
              {{ $t('snippetsPage.filters.clear') }}
            </NButton>
            <NButton
              v-else
              @click="openCreate"
            >
              {{ $t('snippetsPage.createTitle') }}
            </NButton>
          </EmptyState>

          <!-- ── Flat view ── -->
          <div
            v-else-if="snippetsLicensed && viewMode === 'flat'"
            class="snippet-list"
          >
            <SnippetCard
              v-for="s in filtered"
              :key="s.id"
              :snippet="s"
              :favorite="library.data.value.favorites.includes(s.id)"
              :meta="snippetMeta(s)"
              :owner="isOwner(s)"
              show-group
              @favorite="library.toggle(s.id)"
              @copy="copySnippet"
              @duplicate="duplicateSnippet"
              @edit="openEdit"
              @remove="remove"
            />
          </div>

          <!-- ── Grouped view ── -->
          <div
            v-else-if="snippetsLicensed"
            class="space-y-4"
          >
            <div
              v-for="bucket in groupedBuckets"
              :key="bucket.group?.id ?? (bucket.unavailableGroupId != null ? `unavailable-${bucket.unavailableGroupId}` : 'ungrouped')"
              :data-snippet-bucket="bucket.group?.id ?? (bucket.unavailableGroupId != null ? `unavailable-${bucket.unavailableGroupId}` : 'ungrouped')"
            >
              <div class="snippet-group">
                <button
                  type="button"
                  :aria-expanded="!collapsedGroups.has(bucket.group?.id ?? bucket.unavailableGroupId ?? null)"
                  @click="toggleCollapse(bucket.group?.id ?? bucket.unavailableGroupId ?? null)"
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  ><path d="m9 6 6 6-6 6" /></svg>
                  <strong>{{ bucket.group ? bucket.group.name : bucket.unavailableGroupId != null ? $t('snippets.groups.unavailable') : $t('snippets.groups.noGroup') }}</strong>
                  <span v-if="bucket.group">{{ bucket.group.scope === 'TEAM' ? $t('snippets.scopeTeam') : $t('snippets.scopePersonal') }}</span>
                  <span v-if="bucket.unavailableGroupId != null">{{ $t('snippets.groups.unavailableBadge') }}</span>
                  <span>{{ bucket.snippets.length }}</span>
                </button>
                <RowMenu
                  v-if="bucket.group && isGroupOwner(bucket.group)"
                  :name="bucket.group.name"
                  :actions="groupActions()"
                  @select="(key: string) => runGroupAction(key, bucket.group!)"
                />
              </div>

              <!-- Snippets in bucket -->
              <div
                v-if="!collapsedGroups.has(bucket.group?.id ?? bucket.unavailableGroupId ?? null)"
                class="snippet-list"
              >
                <SnippetCard
                  v-for="s in bucket.snippets"
                  :key="s.id"
                  :snippet="s"
                  :favorite="library.data.value.favorites.includes(s.id)"
                  :meta="snippetMeta(s)"
                  :owner="isOwner(s)"
                  @favorite="library.toggle(s.id)"
                  @copy="copySnippet"
                  @duplicate="duplicateSnippet"
                  @edit="openEdit"
                  @remove="remove"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Modal snippet ─────────────────────────────────────────────────────────── -->
    <NModal
      v-if="snippetsLicensed"
      :show="showModal"
      preset="card"
      style="width:min(720px, calc(100vw - 32px));"
      :title="editId !== null ? $t('snippetsPage.editTitle') : $t('snippetsPage.createTitle')"
      @update:show="open => { if (!open) closeForm() }"
    >
      <div class="space-y-3">
        <div>
          <p class="text-xs text-[var(--na-text-muted)] mb-1">
            {{ $t('common.name') }}
          </p>
          <NInput
            v-model:value="form.name"
            :input-props="{ 'aria-label': $t('snippets.namePlaceholder') }"
            :placeholder="$t('snippets.namePlaceholder')"
          />
        </div>
        <div>
          <p class="text-xs text-[var(--na-text-muted)] mb-1">
            {{ $t('snippets.kind.label') }}
          </p>
          <NSelect
            v-model:value="form.kind"
            :aria-label="t('snippets.kind.label')"
            :options="kindOptions"
          />
        </div>
        <div
          v-if="editId === null && form.kind !== 'MACRO'"
          class="snippet-template-strip"
        >
          <button
            type="button"
            class="snippet-template-header"
            :aria-expanded="showSnippetTemplates"
            :aria-label="$t('snippetsPage.templates.title')"
            @click="showSnippetTemplates = !showSnippetTemplates"
          >
            <div>
              <p class="text-xs font-semibold text-[var(--na-text)]">
                {{ $t('snippetsPage.templates.title') }}
              </p>
              <p class="text-[11px] text-[var(--na-text-muted)]">
                {{ $t('snippetsPage.templates.hint') }}
              </p>
            </div>
            <span class="text-xs text-[var(--na-text-muted)]">{{ showSnippetTemplates ? '−' : '+' }}</span>
          </button>
          <div
            v-if="showSnippetTemplates"
            class="snippet-template-list"
          >
            <button
              v-for="template in currentSnippetTemplates"
              :key="template.key"
              type="button"
              class="snippet-template-button"
              @click="applyTemplate(template)"
            >
              <span>{{ template.label }}</span>
              <small>{{ template.description }}</small>
            </button>
          </div>
        </div>
        <NAlert
          v-if="restored"
          type="info"
        >
          {{ t('snippets.macro.draftRestored') }}
        </NAlert>
        <SnippetCommandEditor
          v-model="form"
          :snippets="snippets"
        />

        <div class="snippet-secret-catalog">
          <button
            type="button"
            class="snippet-secret-catalog-header"
            :aria-expanded="showSecretCatalog"
            :aria-label="$t('snippets.secretVariablesTitle')"
            @click="showSecretCatalog = !showSecretCatalog"
          >
            <div>
              <p class="text-xs font-semibold text-[var(--na-text)]">
                {{ $t('snippets.secretVariablesTitle') }}
              </p>
              <p class="text-[11px] text-[var(--na-text-muted)]">
                {{ $t('snippets.secretVariablesHint') }}
              </p>
            </div>
            <span class="text-xs text-[var(--na-text-muted)]">{{ showSecretCatalog ? '−' : '+' }}</span>
          </button>

          <template v-if="showSecretCatalog">
            <div class="snippet-secret-toolbar">
              <NInput
                v-model:value="secretCatalogSearch"
                size="small"
                clearable
                :input-props="{ 'aria-label': $t('snippets.secretVariableSearch') }"
                :placeholder="$t('snippets.secretVariableSearch')"
              />
              <NButton
                size="small"
                secondary
                @click="router.push({ name: 'secrets' })"
              >
                {{ $t('snippets.openSecrets') }}
              </NButton>
            </div>

            <div
              v-if="secretsLoading"
              class="py-4 flex justify-center"
            >
              <NSpin size="small" />
            </div>

            <div
              v-else-if="activeSecrets.length && filteredActiveSecrets.length"
              class="snippet-secret-list"
            >
              <div
                v-for="secret in filteredActiveSecrets"
                :key="secret.id"
                class="snippet-secret-item"
              >
                <div class="min-w-0">
                  <div class="flex min-w-0 items-center gap-2">
                    <code class="snippet-secret-code">{{ secretPlaceholder(secret.alias) }}</code>
                    <NTag
                      size="tiny"
                      :type="secret.scope === 'TENANT' ? 'info' : secret.scope === 'GROUP' ? 'warning' : 'default'"
                    >
                      {{ $t(`secrets.scopes.${secret.scope}`) }}
                    </NTag>
                  </div>
                  <p
                    v-if="secret.description"
                    class="mt-1 truncate text-[11px] text-[var(--na-text-muted)]"
                  >
                    {{ secret.description }}
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-1">
                  <NButton
                    size="tiny"
                    secondary
                    @click="copySecretPlaceholder(secret.alias)"
                  >
                    {{ $t('snippets.copySecretVariable') }}
                  </NButton>
                  <NButton
                    size="tiny"
                    type="primary"
                    secondary
                    @click="insertSecretPlaceholder(secret.alias)"
                  >
                    {{ $t('snippets.insertSecretVariable') }}
                  </NButton>
                </div>
              </div>
            </div>

            <div
              v-else
              class="snippet-secret-empty"
            >
              <p>{{ activeSecrets.length ? $t('snippets.noSecretVariablesFound') : $t('snippets.noSecretVariables') }}</p>
              <NButton
                v-if="!activeSecrets.length"
                size="tiny"
                secondary
                @click="router.push({ name: 'secrets' })"
              >
                {{ $t('secrets.new') }}
              </NButton>
            </div>
          </template>
        </div>

        <div>
          <p class="text-xs text-[var(--na-text-muted)] mb-1">
            {{ $t('common.description') }} ({{ $t('snippetsPage.optional') }})
          </p>
          <NInput
            v-model:value="form.description"
            :input-props="{ 'aria-label': $t('snippets.descriptionPlaceholder') }"
            :placeholder="$t('snippets.descriptionPlaceholder')"
          />
        </div>
        <div class="flex gap-3">
          <div class="flex-1">
            <p class="text-xs text-[var(--na-text-muted)] mb-1">
              {{ $t('snippetsPage.scope') }}
            </p>
            <NSelect
              v-model:value="form.scope"
              :aria-label="t('snippetsPage.scope')"
              :options="scopeOptions"
            />
          </div>
          <div class="flex-1">
            <p class="text-xs text-[var(--na-text-muted)] mb-1">
              {{ $t('snippets.groups.label') }}
            </p>
            <NSelect
              v-model:value="(form as any).groupId"
              :options="groupOptions"
              clearable
              :placeholder="$t('snippets.groups.selectPlaceholder')"
            />
          </div>
        </div>

        <!-- Scope mismatch warning -->
        <div
          v-if="showScopeMismatch"
          class="snippet-warning space-y-1"
        >
          <p class="font-medium">
            {{ $t('snippets.groups.scopeMismatchTitle') }}
          </p>
          <p>{{ $t('snippets.groups.scopeMismatchHint') }}</p>
        </div>

        <div
          v-if="hasSnippetFormPreview"
          class="snippet-form-preview"
        >
          <div class="snippet-form-preview__header">
            <p>{{ $t('snippets.previewTitle') }}</p>
            <span>{{ $t('snippets.previewMasked') }}</span>
          </div>
          <pre>{{ snippetFormPreview }}</pre>
        </div>

        <div
          v-if="formSecretAliases.length > 0"
          class="snippet-warning"
        >
          <p>{{ $t('snippets.usesSecretAliases', { aliases: formSecretAliases.join(', ') }) }}</p>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <NTag
              v-for="status in formSecretAliasStatuses"
              :key="status.alias"
              size="tiny"
              :type="status.state === 'available' ? 'success' : 'error'"
            >
              {{ status.alias }} · {{ status.state === 'available' ? $t('snippets.secretAliasAvailable') : $t('snippets.secretAliasMissing') }}
            </NTag>
          </div>
          <p
            v-if="formHasMissingSecretAliases"
            class="mt-2"
          >
            {{ $t('snippets.secretAliasMissingHint') }}
          </p>
        </div>
        <div
          v-if="formSensitivePatternKeys.length > 0"
          class="snippet-warning"
        >
          <p class="font-medium">
            {{ $t('snippets.sensitivePatternWarning') }}
          </p>
          <p class="mt-1 text-red-200">
            {{ $t('snippets.sensitivePatternHint') }}
          </p>
        </div>
        <div class="flex flex-wrap justify-end gap-2 pt-2 sticky bottom-0 bg-[var(--n-color-modal)] z-10">
          <NButton @click="closeForm">
            {{ $t('common.cancel') }}
          </NButton>
          <NAlert
            v-if="formError"
            type="error"
            role="alert"
          >
            {{ formError }}
          </NAlert>
          <NButton
            type="primary"
            :loading="saving"
            @click="save"
          >
            {{ $t('common.save') }}
          </NButton>
        </div>
      </div>
    </NModal>

    <!-- ── Modal grupo ───────────────────────────────────────────────────────────── -->
    <NModal
      v-if="snippetsLicensed"
      v-model:show="showGroupModal"
      preset="card"
      style="max-width:400px;"
      :title="editGroupId !== null ? $t('snippets.groups.editTitle') : $t('snippets.groups.createTitle')"
    >
      <div class="space-y-3">
        <div>
          <p class="text-xs text-[var(--na-text-muted)] mb-1">
            {{ $t('common.name') }}
          </p>
          <NInput
            v-model:value="groupForm.name"
            :input-props="{ 'aria-label': $t('snippets.groups.namePlaceholder') }"
            :placeholder="$t('snippets.groups.namePlaceholder')"
          />
        </div>
        <div>
          <p class="text-xs text-[var(--na-text-muted)] mb-1">
            {{ $t('snippetsPage.scope') }}
          </p>
          <NSelect
            v-model:value="groupForm.scope"
            :options="scopeOptions"
          />
          <p class="text-[11px] text-[var(--na-text-muted)] mt-1">
            {{ groupForm.scope === 'TEAM' ? $t('snippets.groups.scopeTeamHint') : $t('snippets.groups.scopePersonalHint') }}
          </p>
        </div>
        <div>
          <p class="text-xs text-[var(--na-text-muted)] mb-1">
            {{ $t('common.description') }} ({{ $t('snippetsPage.optional') }})
          </p>
          <NInput
            v-model:value="groupForm.description"
            :input-props="{ 'aria-label': $t('snippets.groups.descriptionPlaceholder') }"
            :placeholder="$t('snippets.groups.descriptionPlaceholder')"
          />
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <NButton @click="showGroupModal = false">
            {{ $t('common.cancel') }}
          </NButton>
          <NButton
            type="primary"
            :loading="savingGroup"
            @click="saveGroup"
          >
            {{ $t('common.save') }}
          </NButton>
        </div>
      </div>
    </NModal>
  </div>
</template>

<style scoped>
.snippet-filter-panel { display: grid; gap: 12px; }
.snippet-search { flex: 1 1 220px; }
.snippet-switch { display: inline-flex; max-width: 100%; padding: 2px; border: 1px solid var(--na-border); border-radius: 8px; }
.snippet-switch button { min-height: 28px; padding: 0 10px; border-radius: 6px; color: var(--na-text-muted); font-size: 13px; }
.snippet-switch button:hover { color: var(--na-text-strong); }
.snippet-switch button[aria-pressed='true'] { background: var(--na-highlight); color: var(--na-text-strong); font-weight: 500; }
.snippet-switch button:focus-visible, .snippet-group > button:focus-visible { outline: 2px solid var(--na-accent); outline-offset: 1px; }
.snippet-list { overflow: hidden; border: 1px solid var(--na-border); border-radius: 10px; background: var(--na-surface); }
.snippet-group { display: flex; align-items: center; gap: 4px; margin-bottom: 6px; }
.snippet-group > button { display: flex; flex: 1; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; min-width: 0; padding: 6px 4px; border-radius: 6px; color: var(--na-text-muted); font-size: 12px; text-align: left; }
.snippet-group strong { color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.snippet-group svg { align-self: center; transition: transform 0.15s ease; }
.snippet-group > button[aria-expanded='true'] svg { transform: rotate(90deg); }
.snippet-warning { padding: 10px 12px; border: 1px solid var(--na-border); border-left: 3px solid var(--na-warning-text); border-radius: 8px; color: var(--na-text); font-size: 12px; }

.snippet-filter-row {
  display: flex;
  align-items: end;
  gap: 8px;
  flex-wrap: wrap;
}

.snippet-filter-field {
  display: grid;
  gap: 4px;
  flex: 1;
  min-width: 0;
}

.snippet-filter-field span {
  color: var(--na-text-muted);
  font-size: 11px;
}

.snippet-template-strip {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--na-border);
  border-radius: 8px;
  background: var(--na-surface-soft);
}

.snippet-template-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  text-align: left;
}

.snippet-template-header:focus-visible {
  border-radius: 6px;
  outline: 2px solid var(--na-accent);
  outline-offset: 3px;
}

.snippet-template-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.snippet-template-button {
  display: grid;
  gap: 3px;
  min-height: 56px;
  padding: 9px 10px;
  border: 1px solid var(--na-border);
  border-radius: 6px;
  background: var(--na-surface);
  text-align: left;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.snippet-template-button:hover,
.snippet-template-button:focus-visible {
  border-color: var(--na-accent);
  background: var(--na-sidebar-hover);
  outline: none;
}

.snippet-template-button span {
  color: var(--na-text-strong);
  font-size: 12px;
  font-weight: 600;
}

.snippet-template-button small {
  color: var(--na-text-muted);
  font-size: 11px;
  line-height: 1.25;
}

.snippet-secret-catalog {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--na-border);
  border-radius: 8px;
  background: var(--na-surface-soft);
}

.snippet-secret-catalog-header,
.snippet-secret-item,
.snippet-secret-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.snippet-secret-catalog-header {
  width: 100%;
  text-align: left;
}

.snippet-secret-catalog-header:focus-visible {
  border-radius: 6px;
  outline: 2px solid var(--na-accent);
  outline-offset: 3px;
}

.snippet-secret-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
}

.snippet-secret-list {
  display: grid;
  gap: 8px;
  max-height: 180px;
  overflow: auto;
  padding-right: 2px;
}

.snippet-secret-item {
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--na-border);
  border-radius: 6px;
  background: var(--na-surface);
}

.snippet-secret-code {
  min-width: 0;
  overflow: hidden;
  color: var(--na-text-strong);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.snippet-secret-empty {
  padding: 9px 10px;
  border: 1px dashed var(--na-border-strong);
  border-radius: 6px;
  color: var(--na-text-muted);
  font-size: 12px;
}

.snippet-form-preview {
  display: grid;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--na-border);
  border-radius: 8px;
  background: var(--na-surface-soft);
}

.snippet-form-preview__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.snippet-form-preview__header p {
  margin: 0;
  color: var(--na-text-strong);
  font-size: 12px;
  font-weight: 600;
}

.snippet-form-preview__header span {
  color: var(--na-text-muted);
  font-size: 11px;
}

.snippet-form-preview pre {
  max-height: 160px;
  margin: 0;
  overflow: auto;
  padding: 8px;
  border-radius: 6px;
  background: var(--na-surface-code);
  color: var(--na-text-strong);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 900px) {
  .snippet-template-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .snippet-template-list {
    grid-template-columns: 1fr;
  }

  .snippet-filter-field {
    min-width: 0;
    width: 100%;
  }

  .snippet-secret-catalog-header,
  .snippet-secret-item,
  .snippet-secret-empty {
    align-items: stretch;
    flex-direction: column;
  }

  .snippet-secret-toolbar {
    grid-template-columns: 1fr;
  }
}
</style>
