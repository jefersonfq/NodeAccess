<script setup lang="ts">
import { computed, h, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NInput, NModal, NSpace, NSpin, NTag, NText, useDialog, useMessage } from 'naive-ui'
import { useAuthStore } from '@/stores/auth'
import { sftpAuditService, sftpAuditResultLabels, type SftpAuditFilters, type SftpAuditRow } from '@/services/sftp-audit.service'
import { sftpService, getSftpErrorMessage, type SftpBackupDiffResponse } from '@/services/sftp.service'

const { t, locale } = useI18n(), auth = useAuthStore(), dialog = useDialog(), message = useMessage()
const rows = ref<SftpAuditRow[]>([]), loading = ref(false), error = ref('')
const hostId = ref(''), actorId = ref(''), source = ref(''), from = ref(''), to = ref('')
const pages = ref<Array<string | undefined>>([undefined]), page = ref(0), nextCursor = ref<string | null>(null)
const detail = ref<SftpAuditRow | null>(null), detailVisible = ref(false), detailLoading = ref(false), detailError = ref('')
const diffVisible = ref(false), diffLoading = ref(false), diffError = ref(''), diffData = ref<SftpBackupDiffResponse | null>(null), busy = ref(false)
const currentOperation = ref('')
let listController: AbortController | undefined, detailController: AbortController | undefined, generation = 0
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
const fields = computed(() => detail.value?.fields ?? {})
const backupAvailable = computed(() => detail.value?.detailsAllowed && fields.value.action === 'writeFile' && fields.value.success === true && typeof fields.value.path === 'string' && typeof fields.value.backupPath === 'string')
const date = (value: string): string => new Date(value).toLocaleString(locale.value)
const label = (row: SftpAuditRow): string => sftpAuditResultLabels[row.result]
const action = (row: SftpAuditRow): string => row.action ? t(`admin.sftpAudit.operations.${row.action}`, row.action) : 'Operação não registrada'
const resultType = (row: SftpAuditRow): 'success' | 'error' | 'info' | 'warning' => ['published', 'remote_read', 'success_recorded'].includes(row.result) ? 'success' : row.result === 'failure_recorded' ? 'error' : ['unknown', 'invalid', 'conflict'].includes(row.result) ? 'warning' : 'info'
const fieldGroups = computed(() => [
  { title: 'Resultado', keys: ['state', 'errorCode', 'errorMessage', 'publicationStatus', 'integrityStatus', 'cleanupStatus', 'cancelRequested', 'completionVerified', 'deliveryVerified'] },
  { title: 'Origem e destino', keys: ['path', 'requestedPath', 'finalPath', 'newPath', 'destinationHostId', 'destinationPath', 'destinationUsername'] },
  { title: 'Arquivo e evidências', keys: ['size', 'expectedBytes', 'confirmedBytes', 'hash', 'sha256', 'operationId', 'transferId', 'revision', 'transport'] },
  { title: 'Backup e metadados', keys: ['backupPath', 'preRestoreBackupPath', 'uploadFileName', 'preservedMode', 'preservedOwnership', 'preservedTimestamps', 'metadataPreservationSkipped', 'metadataPreservationErrors', 'changedLines', 'addedLines', 'removedLines', 'diffSkippedReason'] },
].map(group => ({ ...group, keys: group.keys.filter(key => fields.value[key] !== undefined) })).filter(group => group.keys.length))
const fieldLabels: Record<string, string> = {
  state: 'Estado registrado', errorCode: 'Código do erro', errorMessage: 'Erro', publicationStatus: 'Publicação', integrityStatus: 'Integridade', cleanupStatus: 'Limpeza do temporário', cancelRequested: 'Cancelamento solicitado', completionVerified: 'Conclusão verificada', deliveryVerified: 'Entrega verificada',
  path: 'Caminho', requestedPath: 'Destino solicitado', finalPath: 'Destino final', newPath: 'Novo caminho', destinationHostId: 'Servidor de destino (ID)', destinationPath: 'Caminho de destino', destinationUsername: 'Conta de destino', size: 'Bytes registrados', expectedBytes: 'Bytes esperados', confirmedBytes: 'Bytes confirmados', hash: 'SHA-256', sha256: 'SHA-256', operationId: 'ID da operação', transferId: 'ID da transferência', revision: 'Revisão', transport: 'Transporte',
  backupPath: 'Backup', preRestoreBackupPath: 'Backup antes da restauração', uploadFileName: 'Nome enviado', preservedMode: 'Permissões preservadas', preservedOwnership: 'Proprietário preservado', preservedTimestamps: 'Datas preservadas', metadataPreservationSkipped: 'Metadados não aplicados', metadataPreservationErrors: 'Avisos de metadados', changedLines: 'Linhas alteradas', addedLines: 'Linhas adicionadas', removedLines: 'Linhas removidas', diffSkippedReason: 'Diff indisponível',
}
function fieldValue(key: string): string {
  const value = fields.value[key]
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não'
  return Array.isArray(value) ? value.join('; ') : String(value)
}
function filters(): SftpAuditFilters {
  const params: SftpAuditFilters = {}
  for (const [key, value] of [['hostId', hostId.value], ['actorId', actorId.value]] as const) {
    if (!value.trim()) continue
    const id = Number(value)
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Informe um ID inteiro positivo.')
    params[key] = id
  }
  if (source.value) params.source = source.value
  if (from.value) params.from = new Date(from.value).toISOString()
  if (to.value) params.to = new Date(to.value).toISOString()
  const cursor = pages.value[page.value]
  if (cursor) params.cursor = cursor
  return params
}
async function load(reset = false): Promise<void> {
  if (reset) { page.value = 0; pages.value = [undefined] }
  listController?.abort(); const controller = new AbortController(); listController = controller
  loading.value = true; error.value = ''; rows.value = []; nextCursor.value = null
  try {
    const response = await sftpAuditService.list(filters(), controller.signal)
    if (controller.signal.aborted) return
    rows.value = response.data.data; nextCursor.value = response.data.nextCursor
  } catch (err) {
    const text = await getSftpErrorMessage(err, 'Não foi possível carregar o relatório.')
    if (!controller.signal.aborted) error.value = text
  }
  finally { if (!controller.signal.aborted) loading.value = false }
}
function clear(): void { hostId.value = ''; actorId.value = ''; source.value = ''; from.value = ''; to.value = ''; void load(true) }
function next(): void { if (!nextCursor.value) return; pages.value[++page.value] = nextCursor.value; void load() }
function previous(): void { if (page.value > 0) { page.value--; void load() } }
async function openDetail(row: SftpAuditRow): Promise<void> {
  generation++; detailController?.abort(); const controller = new AbortController(); detailController = controller
  detail.value = row; detailVisible.value = true; detailLoading.value = true; detailError.value = ''; diffData.value = null; currentOperation.value = ''
  try {
    const response = await sftpAuditService.detail(row, controller.signal)
    if (!controller.signal.aborted) detail.value = response.data
  } catch (err) {
    const text = await getSftpErrorMessage(err, 'Não foi possível carregar os detalhes.')
    if (!controller.signal.aborted) detailError.value = text
  }
  finally { if (!controller.signal.aborted) detailLoading.value = false }
}
async function inspectCurrentTransfer(): Promise<void> {
  const row = detail.value, controller = detailController, id = fields.value.transferId
  if (!row || !controller || controller.signal.aborted || typeof id !== 'string') return
  busy.value = true
  try {
    const value = await sftpAuditService.currentTransfer(row.hostId, id, controller.signal)
    if (!controller.signal.aborted) currentOperation.value = `Estado atual: ${value.state}. ${value.cleanupStatus === 'removed' ? 'Temporário removido.' : 'Limpeza ainda não confirmada.'}`
  } catch (error) {
    const text = await getSftpErrorMessage(error, 'Não foi possível consultar esta operação.')
    if (!controller.signal.aborted) currentOperation.value = text
  } finally { if (!controller.signal.aborted) busy.value = false }
}
async function viewDiff(): Promise<void> {
  if (!backupAvailable.value || !detail.value) return
  const current = ++generation, row = detail.value
  diffVisible.value = true; diffLoading.value = true; diffError.value = ''; diffData.value = null
  try {
    const response = await sftpService.backupDiff(row.hostId, String(fields.value.path), String(fields.value.backupPath))
    if (current === generation) diffData.value = response.data
  } catch (err) {
    const text = await getSftpErrorMessage(err, t('admin.sftpAudit.diff.error'))
    if (current === generation) diffError.value = text
  }
  finally { if (current === generation) diffLoading.value = false }
}
async function downloadBackup(): Promise<void> {
  if (!backupAvailable.value || !detail.value) return
  const current = generation, row = detail.value, path = String(fields.value.path), backup = String(fields.value.backupPath)
  busy.value = true
  try {
    const response = await sftpService.downloadBackup(row.hostId, path, backup)
    if (current === generation) sftpService.saveBlobAs(response.data, backup.split('/').pop() || 'backup.bak')
  } catch (err) {
    const text = await getSftpErrorMessage(err, t('admin.sftpAudit.backupDownload.error'))
    if (current === generation) message.error(text)
  }
  finally { if (current === generation) busy.value = false }
}
function confirmRestore(): void {
  if (!backupAvailable.value || !detail.value) return
  const current = generation, row = detail.value, path = String(fields.value.path), backup = String(fields.value.backupPath)
  dialog.warning({ title: t('admin.sftpAudit.restore.title'),
    content: () => h('div', { style: 'overflow-wrap:anywhere' }, t('admin.sftpAudit.restore.confirm', { path, backupPath: backup })),
    style: { width: 'min(440px, calc(100vw - 32px))' }, positiveText: t('admin.sftpAudit.restore.confirmButton'), negativeText: t('admin.sftpAudit.restore.cancelButton'),
    onPositiveClick: async () => {
      if (current !== generation) return
      busy.value = true
      try { await sftpService.restoreBackup(row.hostId, path, backup); if (current === generation) { message.success(t('admin.sftpAudit.restore.success')); await load(true) } }
      catch (err) {
        const text = await getSftpErrorMessage(err, t('admin.sftpAudit.restore.error'))
        if (current === generation) message.error(text)
      }
      finally { if (current === generation) busy.value = false }
    },
  })
}
function invalidate(): void {
  generation++; listController?.abort(); detailController?.abort(); rows.value = []; detail.value = null; detailVisible.value = false
  diffVisible.value = false; diffData.value = null; diffLoading.value = false; busy.value = false; loading.value = false; dialog.destroyAll()
}
watch(() => [auth.user?.id, auth.user?.tenantId, auth.user?.actingTenantId, auth.isAuthenticated], () => { invalidate(); if (auth.isAuthenticated) void load(true) })
watch(detailVisible, visible => { if (!visible) { detailController?.abort(); generation++; diffVisible.value = false; busy.value = false } })
onMounted(() => { void load() })
onBeforeUnmount(invalidate)
</script>

<template>
  <main class="sftp-report">
    <h1>{{ t('admin.sftpAudit.title') }}</h1>
    <NText depth="3">
      Eventos com tenant registrado. Registros antigos sem esse vínculo não são atribuídos ao tenant atual. Horários em {{ timezone }}.
    </NText>
    <NCard>
      <form
        class="filters"
        @submit.prevent="load(true)"
      >
        <label for="sftp-audit-host">Servidor (ID)<NInput
          v-model:value="hostId"
          inputmode="numeric"
          :input-props="{ id: 'sftp-audit-host', 'aria-label': 'Servidor (ID)' }"
        /></label>
        <label for="sftp-audit-actor">Usuário (ID)<NInput
          v-model:value="actorId"
          inputmode="numeric"
          :input-props="{ id: 'sftp-audit-actor', 'aria-label': 'Usuário (ID)' }"
        /></label>
        <label for="sftp-audit-source">Origem<select
          id="sftp-audit-source"
          v-model="source"
          aria-label="Origem dos eventos"
        >
          <option value="">Todas</option>
          <option value="transfer">Transferências</option>
          <option value="legacy">Operações anteriores</option>
        </select></label>
        <label>De<input
          v-model="from"
          type="datetime-local"
          aria-label="Início do período"
        ></label>
        <label>Até<input
          v-model="to"
          type="datetime-local"
          aria-label="Fim do período"
        ></label>
        <NSpace>
          <NButton
            attr-type="submit"
            type="primary"
            :loading="loading"
          >
            Buscar
          </NButton><NButton @click="clear">
            Limpar
          </NButton>
        </NSpace>
      </form>
    </NCard>
    <NAlert
      v-if="error"
      type="error"
      role="alert"
    >
      {{ error }} <NButton
        size="small"
        @click="load()"
      >
        Tentar novamente
      </NButton>
    </NAlert>
    <NSpin
      :show="loading"
      aria-label="Carregando eventos"
    >
      <p
        v-if="!loading && !error && !rows.length"
        role="status"
      >
        Nenhum evento encontrado para este período e filtros.
      </p>
      <ul
        class="events"
        aria-label="Eventos SFTP"
      >
        <li
          v-for="row in rows"
          :key="`${row.source}:${row.id}`"
          class="event"
        >
          <div class="event-main">
            <strong>{{ action(row) }}</strong><NTag
              :type="resultType(row)"
              size="small"
            >
              {{ label(row) }}
            </NTag><span class="path">{{ row.path ?? 'Caminho não disponível' }}</span><span>{{ row.hostNameCurrent ? `${row.hostNameCurrent} (nome atual)` : 'Servidor' }} · #{{ row.hostId }}</span>
          </div>
          <div class="event-context">
            <time :datetime="row.timestamp">{{ date(row.timestamp) }}</time><span>{{ row.actorNameCurrent ? `${row.actorNameCurrent} (nome atual)` : 'Usuário' }} · #{{ row.actorId }}</span>
          </div>
          <NButton
            size="small"
            :aria-label="`Detalhes: ${action(row)}, ${date(row.timestamp)}`"
            @click="openDetail(row)"
          >
            Detalhes
          </NButton>
        </li>
      </ul>
    </NSpin>
    <nav
      aria-label="Paginação de eventos"
      class="pagination"
    >
      <NButton
        :disabled="loading || page === 0"
        @click="previous"
      >
        Anterior
      </NButton><span>Página {{ page + 1 }}</span><NButton
        :disabled="loading || !nextCursor"
        @click="next"
      >
        Próxima
      </NButton><NButton
        :disabled="loading"
        @click="load(true)"
      >
        Atualizar
      </NButton>
    </nav>
    <NModal
      v-model:show="detailVisible"
      preset="card"
      title="Detalhes do evento SFTP"
      class="detail-modal"
      style="width:min(820px, calc(100vw - 32px));overflow-wrap:anywhere"
    >
      <NSpin :show="detailLoading">
        <template v-if="detail">
          <h2>{{ action(detail) }} — {{ label(detail) }}</h2>
          <p>{{ date(detail.timestamp) }} · {{ detail.source }} · {{ detail.id }}</p>
          <p>Usuário #{{ detail.actorId }} · Servidor #{{ detail.hostId }}</p>
          <NAlert
            v-if="detailError"
            type="error"
          >
            {{ detailError }} <NButton @click="openDetail(detail)">
              Tentar novamente
            </NButton>
          </NAlert>
          <NAlert
            v-if="!detail.detailsAllowed"
            type="warning"
          >
            Detalhes do recurso indisponíveis para seu acesso atual.
          </NAlert>
          <NAlert
            v-if="detail.result === 'remote_read'"
            type="info"
          >
            A leitura remota foi concluída. A entrega ao navegador e o salvamento no computador não foram verificados.
          </NAlert>
          <section
            v-for="group in fieldGroups"
            :key="group.title"
          >
            <h3>{{ group.title }}</h3><dl>
              <template
                v-for="key in group.keys"
                :key="key"
              >
                <dt>{{ fieldLabels[key] }}</dt><dd>{{ fieldValue(key) }}</dd>
              </template>
            </dl>
          </section>
          <NButton
            v-if="detail.detailsAllowed && detail.actorId === auth.user?.id && typeof fields.transferId === 'string'"
            :loading="busy"
            @click="inspectCurrentTransfer"
          >
            Consultar estado atual e limpar temporário confirmado
          </NButton>
          <p
            v-if="currentOperation"
            role="status"
          >
            {{ currentOperation }}
          </p>
          <NSpace v-if="backupAvailable">
            <NButton
              :disabled="busy"
              @click="viewDiff"
            >
              {{ t('admin.sftpAudit.diff.button') }}
            </NButton><NButton
              :loading="busy"
              @click="downloadBackup"
            >
              {{ t('admin.sftpAudit.backupDownload.button') }}
            </NButton><NButton
              type="warning"
              :disabled="busy"
              @click="confirmRestore"
            >
              {{ t('admin.sftpAudit.restore.button') }}
            </NButton>
          </NSpace>
        </template>
      </NSpin>
    </NModal>
    <NModal
      v-model:show="diffVisible"
      preset="card"
      :title="t('admin.sftpAudit.diff.title')"
      class="detail-modal"
      style="width:min(820px, calc(100vw - 32px));overflow-wrap:anywhere"
    >
      <NSpin :show="diffLoading">
        <NAlert
          v-if="diffError"
          type="error"
        >
          {{ diffError }} <NButton @click="viewDiff">
            Tentar novamente
          </NButton>
        </NAlert><template v-if="diffData">
          <p class="path">
            {{ diffData.path }}
          </p><pre class="diff">{{ diffData.diffMasked || diffData.skippedReason }}</pre>
        </template>
      </NSpin>
    </NModal>
  </main>
</template>

<style scoped>
.sftp-report { padding: 24px; display: grid; gap: 16px; min-width: 0; }
h1 { font-size: 1.25rem; font-weight: 600; margin: 0; }
h2, h3 { font-weight: 600; margin: 12px 0; }
.filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; }
.filters label { display: grid; gap: 5px; min-width: 140px; flex: 1; }
.filters label:has(input[type=datetime-local]) { min-width: 200px; }
.filters input[type=datetime-local], .filters select { box-sizing: border-box; width: 100%; min-height: 34px; border: 1px solid currentColor; border-radius: 4px; padding: 4px; background: transparent; color: inherit; max-width: 100%; }
:global(body[data-theme='dark']) .filters input[type=datetime-local], :global(body[data-theme='dark']) .filters select { color-scheme: dark; }
:global(body[data-theme='light']) .filters input[type=datetime-local], :global(body[data-theme='light']) .filters select { color-scheme: light; }
.events { list-style: none; padding: 0; margin: 0; }
.event { display: grid; grid-template-columns: minmax(0, 1fr) minmax(140px, 220px) auto; align-items: start; gap: 16px; padding: 16px 0; border-bottom: 1px solid #80808055; }
.event-main, .event-context { display: flex; flex-wrap: wrap; gap: 6px 12px; min-width: 0; }
.event-context { font-size: .85rem; flex-direction: column; }
.path { flex-basis: 100%; overflow-wrap: anywhere; font-family: monospace; }
.event .path { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.pagination { display: flex; align-items: center; justify-content: end; gap: 12px; flex-wrap: wrap; }
.detail-modal { width: min(820px, calc(100vw - 32px)); overflow-wrap: anywhere; }
dl { display: grid; grid-template-columns: minmax(100px, 1fr) minmax(0, 3fr); gap: 8px 16px; } dt { font-weight: 500; } dd { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.diff { background: #f1f5f9; color: #0f172a; padding: 12px; overflow: auto; max-height: 55vh; white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 640px) { .sftp-report { padding: 16px; } .event { grid-template-columns: minmax(0, 1fr) auto; } .event-main { grid-column: 1 / -1; } .event-context { grid-column: 1; } dl { grid-template-columns: 1fr; } dd { margin-bottom: 8px; } }
</style>
