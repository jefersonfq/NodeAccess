<script setup lang="ts">
import { trimTrailingCharacters } from '@/services/text-boundaries'
import type { TerminalPaneHandle } from './terminal-pane-handle'
import TerminalConnectionDiagnostic from '@/components/TerminalConnectionDiagnostic.vue'
import NTooltip from '@/components/ActionTooltip'
import { ref, computed, watch, onMounted, onBeforeUnmount, onUnmounted, nextTick } from 'vue'
import { NInput, NPopconfirm, NButton, NSelect, NText, NPopover, NModal, NCard, NAlert } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { useTerminal, termSettings, setFontSize, setTheme, applyTerminalPreset, setShowTerminalToolbar, themeOptions, presetOptions, currentThemeColors, type HostKeyVerificationChallenge, type CredentialsChallenge, type SavePasswordOffer, type TunnelState, type ConnectionMethod } from '@/composables/useTerminal'
import { usePlatform } from '@/composables/usePlatform'
import { useTerminalStore } from '@/stores/terminals'
import { integrationService } from '@/services/integration.service'
import { useAuthStore } from '@/stores/auth'
import { isTerminalAutocompleteShortcut, terminalCompletionDisplayParts, terminalCompletionInsertion, type TerminalCompletion } from '@/services/terminal-autocomplete.service'
import { suggestPremiumTerminalCompletions } from '@/services/terminal-autocomplete-engine.service'
import { setTerminalAutocompleteHistoryEnabled, terminalAutocompleteHistoryEnabled, clearTerminalAutocompleteHistory, readTerminalAutocompleteHistory, recordTerminalAutocompleteHistory } from '@/services/terminal-autocomplete-history.service'
import { canSuggestRemotePaths, clearRemotePathAutocomplete, suggestRemotePathsDetailed, type RemoteAutocompleteState } from '@/services/terminal-path-autocomplete.service'
import { positionTerminalAutocomplete, type TerminalAutocompleteAnchor } from '@/services/terminal-autocomplete-position.service'
import { TerminalSessionEntityIndex } from '@/services/terminal-session-entity-index.service'
import { TerminalOscCommandTracker } from '@/services/terminal-osc-command.service'
import { saveTerminalOutput, terminalOutputFilename } from '@/services/terminal-output-export.service'
import { createHighlightClient, HighlightError, highlightErrorMessage } from '@/terminal/terminal-highlight-client'

const props = defineProps<{
  hostId:  number
  tabId:   string
  visible: boolean
  connectInBackground?: boolean
  connectionToken?: string
  endedActions?: boolean
  /** O host permite corrigir credenciais por esta tela (PEM ou edição do host). */
  credentialAction?: boolean
  aiPrefixEnabled?: boolean
  autocompleteEnabled?: boolean
  compact?: boolean
  minimal?: boolean
}>()

const emit = defineEmits<{
  closeEnded:             []
  editCredentials:        []
  connected:              [hostName: string]
  sessionChange:          [sessionId: number | null]
  statusChange:           [status: string]
  errorChange:            [error: string | null]
  errorCodeChange:        [errorCode: string | null]
  latencyChange:          [ms: number]
  tunnelsChange:          [state: TunnelState]
  hostKeyVerificationRequired: [challenge: HostKeyVerificationChallenge]
  credentialsRequired:    [challenge: CredentialsChallenge]
  savePasswordOffer:      [offer: SavePasswordOffer]
  output:                 [chunk: string]
  hostSwitcherRequested:  []
  snippetQuickPickerRequested: []
  connectionRouteChange:  [connectionMethod: ConnectionMethod | null, agentName: string | null]
  aiPrefixRequested:       [mode: 'command' | 'context']
  autocompleteRequested:   []
}>()

const { t } = useI18n()
const termStore   = useTerminalStore()
const authStore = useAuthStore()
const terminalEl  = ref<HTMLElement | null>(null)
const terminalContainerEl = ref<HTMLElement | null>(null)
const searchInputEl = ref<{ focus: () => void } | null>(null)
const copyModeEl  = ref<HTMLElement | null>(null)
const showSearch  = ref(false)
const showInfo    = ref(false)
const showCopyMode = ref(false)
const copyModeText = ref('')
const searchQuery = ref('')
const zoomFeedback = ref('')
let fullAutocompleteInput = ''
let autocompleteInputCursor = 0
const currentInput = ref('')
const currentInputHasSuffix = ref(false)
const showInlineAutocomplete = ref(false)
const autocompleteIndex = ref(0)
const autocompletePopupEl = ref<HTMLElement | null>(null)
const autocompleteAnchor = ref<TerminalAutocompleteAnchor>({ left: 16, top: 40, cellHeight: 18 })
const autocompletePosition = ref({ left: 16, top: 8, width: 256, placement: 'above' })
const remoteAutocompleteItems = ref<TerminalCompletion[]>([])
const remoteAutocompleteState = ref<RemoteAutocompleteState | 'idle' | 'loading'>('idle')
const remoteAutocompleteDirectory = ref<string | null>(null)
const autocompleteForced = ref(false)
const recentAutocompleteValues = ref<string[]>([])
const rememberAutocompleteHistory = ref(true)
const sessionEntityIndex = new TerminalSessionEntityIndex()
const sessionEntityVersion = ref(0)
const lastSubmittedCommand = ref('')
const oscCommandTracker = new TerminalOscCommandTracker()
let pendingSuccessfulHistoryValue: string | null = null
let autocompleteRequestVersion = 0
let remoteAutocompleteTimer: ReturnType<typeof setTimeout> | null = null
let remoteAutocompleteController: AbortController | null = null
const REMOTE_AUTOCOMPLETE_DEBOUNCE_MS = 120
const REMOTE_AUTOCOMPLETE_TIMEOUT_MS = 2_500
const autocompleteItems = computed(() => {
  if (!props.autocompleteEnabled) return []
  void sessionEntityVersion.value
  const local = suggestPremiumTerminalCompletions({ line: currentInput.value, limit: 6, recentValues: recentAutocompleteValues.value, dynamicItems: sessionEntityIndex.suggest(currentInput.value, 6) }).filter((item) => autocompleteForced.value || !currentInput.value || item.value.toLowerCase().startsWith(currentInput.value.toLowerCase()))
  return [...remoteAutocompleteItems.value, ...local].filter((item, index, all) => all.findIndex((candidate) => candidate.value === item.value) === index).slice(0, 8)
})
const activeAutocompleteId = computed(() => autocompleteItems.value[autocompleteIndex.value] ? `terminal-autocomplete-${props.tabId}-${autocompleteIndex.value}` : undefined)

const { platform, shortcuts, isSnippetShortcutEvent, isHostSwitcherShortcutEvent } = usePlatform()

const { status, error, errorCode, closedReason, sessionId, hostName, isScrolledUp, latency, currentDirectory, tunnelState, hostKeyChallenge, credentialsChallenge, savePasswordOffer, outputVersion, latestOutputChunk, connectionMethod, agentName, terminalMetrics, activeHighlightRules, focusedHighlightRuleId, highlightWarning, mount, connect, reconnect: rawReconnect, disconnect, fit, focus,
        searchNext, searchPrev, focusHighlightRule, clear, scrollToBottom, sendText, sendSnippetText, sendSecretText, sendCredentialsResponse, dismissSavePasswordOffer, canInsertAiCommand, getBufferText, getSelectionText, getCursorAnchor, setDisableStdin, isMouseTrackingEnabled, setAiPrefixHandler } = useTerminal(props.tabId)
const showHighlightMatches = ref(false)
const showHighlightControls = ref(false)
const highlightTrigger = ref<HTMLButtonElement | null>(null)
function closeHighlightControls(): void {
  showHighlightControls.value = false
  highlightTrigger.value?.focus()
}
watch(() => termSettings.showTerminalToolbar && !props.minimal && props.visible, (visible) => {
  if (!visible) showHighlightControls.value = false
})
const highlightMatchedLines = ref<Array<{ text: string; ruleNames: string[] }>>([])
let highlightLineCarry = ''

const matchedLineClient = createHighlightClient()
const matchedLineWarning = ref('')
let matchedVersion = 0
let matchingLines = false
let pendingMatchedLines: string[] = []
onBeforeUnmount(() => { matchedVersion++; pendingMatchedLines = []; matchedLineClient.dispose() })
watch([activeHighlightRules, focusedHighlightRuleId, showHighlightMatches], () => {
  matchedVersion++; matchedLineClient.cancel(); pendingMatchedLines = []; highlightMatchedLines.value = []; highlightLineCarry = ''; matchedLineWarning.value = ''
})
async function drainMatchedLines(): Promise<void> {
  if (matchingLines) return
  matchingLines = true
  const current = matchedVersion
  const rules = focusedHighlightRuleId.value ? activeHighlightRules.value.filter(rule => rule.id === focusedHighlightRuleId.value) : activeHighlightRules.value
  try {
    while (pendingMatchedLines.length && current === matchedVersion) {
      const batch = pendingMatchedLines.splice(0, 40)
      const result = await matchedLineClient.run({ rows: batch.map((text, index) => ({ key: String(index), text, rules, independent: true })) })
      if (current !== matchedVersion) return
      for (const row of result.rows) {
        const ruleNames = rules.filter(rule => row.counts[rule.id] > 0).map(rule => rule.name)
        if (ruleNames.length) highlightMatchedLines.value.push({ text: batch[Number(row.key)], ruleNames })
      }
      if (highlightMatchedLines.value.length > 200) highlightMatchedLines.value.splice(0, highlightMatchedLines.value.length - 200)
    }
  } catch (error) {
    if (current === matchedVersion && !(error instanceof HighlightError && error.code === 'superseded')) {
      pendingMatchedLines = []; matchedLineWarning.value = highlightErrorMessage(error)
    }
  } finally {
    matchingLines = false
    if (pendingMatchedLines.length) void drainMatchedLines()
  }
}
watch(latestOutputChunk, (chunk) => {
  if (!showHighlightMatches.value || !chunk || !activeHighlightRules.value.length || matchedLineWarning.value) return
  const normalized = `${highlightLineCarry}${chunk}`.replace(/\x1b\[[0-?]*[ -\/]*[@-~]/g, '')
  const lines = normalized.split(/\r?\n/)
  highlightLineCarry = lines.pop() ?? ''
  if (highlightLineCarry.length > 65536 || pendingMatchedLines.length + lines.length > 2000 || lines.reduce((sum, line) => sum + line.length, 0) + pendingMatchedLines.reduce((sum, line) => sum + line.length, 0) > 262144) {
    highlightLineCarry = ''; pendingMatchedLines = []; matchedLineClient.cancel(); matchedLineWarning.value = 'A lista de destaques foi pausada: o conteúdo excedeu o limite de análise.'; return
  }
  pendingMatchedLines.push(...lines)
  void drainMatchedLines()
})
function toggleHighlightMatches(): void {
  showHighlightMatches.value = !showHighlightMatches.value
  if (showHighlightMatches.value) { highlightMatchedLines.value = []; highlightLineCarry = '' }
  else focus()
}

function findHighlight(rule: typeof activeHighlightRules.value[number]): void {
  searchQuery.value = rule.pattern
  showSearch.value = true
  void nextTick(() => searchNext(rule.pattern))
}

const aiPrefixHint = ref(false)
const aiHintAnchor = ref({left:16,top:40,cellHeight:18})
watch(() => props.aiPrefixEnabled, (enabled) => {
  if (!enabled) aiPrefixHint.value = false
  setAiPrefixHandler(enabled ? (mode): void => {
    if (mode === 'hint') { aiPrefixHint.value = true; aiHintAnchor.value = getCursorAnchor() ?? aiHintAnchor.value }
    else { aiPrefixHint.value = false; if (mode !== 'hide') emit('aiPrefixRequested', mode) }
  } : null)
}, { immediate: true })

// Metadados da aba (IP, porta, auth, connectedAt)
const tabInfo = computed(() => termStore.tabs.find((tab) => tab.id === props.tabId))
const jiraTicketModalVisible = ref(false)
const jiraTicketInput = ref('')
const jiraTicketError = ref<string | null>(null)
const jiraTicketValidating = ref(false)
const jiraBreakGlassReason = ref('')
const jiraBreakGlassEnabled = ref(false)
const jiraPolicyEnabled = ref(false)
const jiraCloseModalVisible = ref(false)
const jiraClosing = ref(false)
const jiraCloseResult = ref<string | null>(null)
let resolveJiraTicket: ((value: boolean) => void) | null = null
let jiraPolicyRefreshTimer: ReturnType<typeof setInterval> | null = null

function stopJiraPolicyRefresh(): void {
  if (jiraPolicyRefreshTimer) clearInterval(jiraPolicyRefreshTimer)
  jiraPolicyRefreshTimer = null
}

async function refreshJiraPolicyWhileOpen(): Promise<void> {
  if (!jiraTicketModalVisible.value) return
  try {
    const { data: policy } = await integrationService.getJiraSessionPolicy(props.hostId)
    jiraPolicyEnabled.value = policy.enabled
    jiraBreakGlassEnabled.value = policy.enabled && policy.required && policy.breakGlassEnabled
    if (!policy.enabled || !policy.required) {
      jiraTicketModalVisible.value = false
      stopJiraPolicyRefresh()
      resolveJiraTicket?.(true)
      resolveJiraTicket = null
    }
  } catch {
    jiraPolicyEnabled.value = false
    jiraBreakGlassEnabled.value = false
  }
}

async function prepareJiraAuthorization(): Promise<boolean> {
  // The gateway authorizes public JIT using its scoped connection token.
  if (props.connectionToken) return true
  const tab = tabInfo.value
  if (!tab) return false
  jiraPolicyEnabled.value = false
  jiraBreakGlassEnabled.value = false
  jiraTicketError.value = null
  try {
    const { data: policy } = await integrationService.getJiraSessionPolicy(props.hostId)
    jiraPolicyEnabled.value = policy.enabled
    jiraBreakGlassEnabled.value = policy.enabled && policy.required && policy.breakGlassEnabled
    if (!policy.enabled) {
      termStore.clearJiraAuthorization(props.tabId)
      return true
    }
    if (tab.jiraSessionGrant) return true
    if (policy.enabled && policy.required) {
      jiraTicketModalVisible.value = true
      stopJiraPolicyRefresh()
      jiraPolicyRefreshTimer = setInterval(() => void refreshJiraPolicyWhileOpen(), 5_000)
      return await new Promise<boolean>((resolve) => { resolveJiraTicket = resolve })
    }
    return true
  } catch {
    return true
  }
}

async function confirmJiraTicket(): Promise<void> {
  const ticketKey = jiraTicketInput.value.trim().toUpperCase()
  if (!ticketKey) { jiraTicketError.value = 'Informe a chave do ticket, por exemplo OPS-123.'; return }
  jiraTicketValidating.value = true
  jiraTicketError.value = null
  try {
    const { data } = await integrationService.authorizeJiraSession({ hostId: props.hostId, ticketKey })
    termStore.setJiraAuthorization(props.tabId, data)
    jiraTicketModalVisible.value = false
    stopJiraPolicyRefresh()
    resolveJiraTicket?.(true)
    resolveJiraTicket = null
  } catch (err: unknown) {
    const e = err as { response?: { data?: { message?: string } } }
    jiraTicketError.value = e.response?.data?.message ?? 'Não foi possível validar o ticket no Jira.'
  } finally { jiraTicketValidating.value = false }
}

async function confirmJiraBreakGlass(): Promise<void> {
  if (jiraBreakGlassReason.value.trim().length < 10) { jiraTicketError.value = 'Informe uma justificativa com pelo menos 10 caracteres.'; return }
  jiraTicketValidating.value = true
  try {
    const { data: policy } = await integrationService.getJiraSessionPolicy(props.hostId)
    jiraPolicyEnabled.value = policy.enabled
    jiraBreakGlassEnabled.value = policy.enabled && policy.required && policy.breakGlassEnabled
    if (!jiraBreakGlassEnabled.value) {
      jiraTicketModalVisible.value = false
      stopJiraPolicyRefresh()
      resolveJiraTicket?.(true)
      resolveJiraTicket = null
      return
    }
    const { data } = await integrationService.authorizeJiraSession({ hostId: props.hostId, breakGlassReason: jiraBreakGlassReason.value.trim() })
    termStore.setJiraAuthorization(props.tabId, data)
    jiraTicketModalVisible.value = false
    stopJiraPolicyRefresh()
    resolveJiraTicket?.(true)
    resolveJiraTicket = null
  } catch (err: unknown) {
    const e = err as { response?: { data?: { message?: string } } }
    jiraTicketError.value = e.response?.data?.message ?? 'Break-glass não autorizado.'
  } finally { jiraTicketValidating.value = false }
}

async function closeJiraInteraction(): Promise<void> {
  const interactionId = tabInfo.value?.jiraInteractionId
  if (!interactionId) return
  jiraClosing.value = true
  try {
    const auditUrl = sessionId.value ? `${window.location.origin}/admin/session-audit/${sessionId.value}` : `${window.location.origin}/admin/session-audit`
    const { data } = await integrationService.closeJiraInteraction(interactionId, auditUrl)
    jiraCloseResult.value = data.queuedActions.length ? `${data.queuedActions.length} ação(ões) Jira foram enfileiradas.` : 'Atendimento encerrado sem alterações no Jira.'
  } catch { jiraCloseResult.value = 'Não foi possível encerrar o atendimento.' }
  finally { jiraClosing.value = false }
}

function cancelJiraTicket(): void {
  jiraTicketModalVisible.value = false
  stopJiraPolicyRefresh()
  resolveJiraTicket?.(false)
  resolveJiraTicket = null
}

async function connectWithJira(): Promise<void> {
  if (!await prepareJiraAuthorization()) return
  await connect(props.hostId, props.connectionToken, tabInfo.value?.jiraSessionGrant ?? undefined)
}

let reconnectPending = false
async function reconnect(hostId = props.hostId, connectionToken = props.connectionToken): Promise<void> {
  if (reconnectPending) return
  reconnectPending = true
  try {
    if (!await prepareJiraAuthorization()) return
    await rawReconnect(hostId, connectionToken, tabInfo.value?.jiraSessionGrant ?? undefined)
  } finally { reconnectPending = false }
}

// ── Ações após término/falha da sessão (R/E/X/S e faixa flutuante) ─────────
// O desafio de host key tem modal próprio; R/X/S não competem com ele.
const sessionEnded = computed(() => !!props.endedActions && !hostKeyChallenge.value && (status.value === 'error' || status.value === 'closed'))
const canEditCredentials = computed(() => sessionEnded.value && !!props.credentialAction && errorCode.value === 'AUTH_FAILED')
const endedActionsDismissed = ref(false)
const outputSaveFeedback = ref<string | null>(null)
let outputSaveFeedbackTimer: ReturnType<typeof setTimeout> | null = null
watch(status, (value) => {
  if (value === 'connecting' || value === 'connected') endedActionsDismissed.value = false
})

function endedActionsHintText(): string {
  // errorCode já está definido quando o erro é escrito no terminal.
  return props.credentialAction && errorCode.value === 'AUTH_FAILED'
    ? t('terminal.endedActions.hintWithEdit')
    : t('terminal.endedActions.hint')
}

function showOutputSaveFeedback(text: string | null): void {
  outputSaveFeedback.value = text
  if (outputSaveFeedbackTimer) clearTimeout(outputSaveFeedbackTimer)
  outputSaveFeedbackTimer = text ? setTimeout(() => { outputSaveFeedback.value = null }, 5000) : null
}

async function saveOutputToFile(): Promise<void> {
  const label = tabInfo.value?.customName || tabInfo.value?.hostName || hostName.value || `host-${props.hostId}`
  try {
    const result = await saveTerminalOutput(getBufferText(), terminalOutputFilename(label))
    if (result === 'saved') showOutputSaveFeedback(t('terminal.endedActions.saved'))
    else if (result === 'downloaded') showOutputSaveFeedback(t('terminal.endedActions.downloaded'))
  } catch {
    showOutputSaveFeedback(t('terminal.endedActions.saveFailed'))
  }
}

function runEndedAction(key: string): void {
  if (key === 'r') void reconnect()
  else if (key === 'x') emit('closeEnded')
  else if (key === 's') void saveOutputToFile()
  else if (key === 'e' && canEditCredentials.value) emit('editCredentials')
}
const detectedPlatformLabel = computed(() => {
  if (platform === 'macos') return 'macOS'
  if (platform === 'windows') return 'Windows'
  return 'Linux'
})
const copyShortcutHint = computed(() => (platform === 'macos' ? '⌘C' : 'Ctrl+Shift+C'))
const pasteShortcutHint = computed(() => (platform === 'macos' ? '⌘V' : 'Ctrl+Shift+V / Shift+Insert'))
const shouldShowRecommendedPreset = computed(() => termSettings.preset !== platform)
const shortcutRows = computed(() => [
  { label: t('terminal.shortcutCopy'), value: copyShortcutHint.value, enabled: true },
  { label: t('terminal.shortcutPaste'), value: pasteShortcutHint.value, enabled: true },
  { label: t('terminal.shortcutFind'), value: shortcuts.find, enabled: true },
  { label: t('terminal.shortcutHostSearch'), value: shortcuts.hostSwitcher, enabled: shortcuts.hostSwitcher !== '—' },
  { label: t('terminal.shortcutSnippets'), value: shortcuts.snippets, enabled: shortcuts.snippets !== '—' },
  { label: t('terminal.shortcutFiles'), value: shortcuts.files, enabled: true },
  { label: t('terminal.shortcutAutocomplete'), value: 'Ctrl+Space', enabled: props.autocompleteEnabled === true },
  { label: t('terminal.shortcutFontIncrease'), value: shortcuts.fontIncrease, enabled: true },
  { label: t('terminal.shortcutFontDecrease'), value: shortcuts.fontDecrease, enabled: true },
])

// Tempo de sessão formatado
const elapsed = ref('')
let elapsedTimer: ReturnType<typeof setInterval> | null = null
let pendingRefitTimers: ReturnType<typeof setTimeout>[] = []
let containerResizeObserver: ResizeObserver | null = null
let zoomFeedbackTimer: ReturnType<typeof setTimeout> | null = null

function formatElapsed(from: Date | undefined): string {
  if (!from) return '—'
  const secs = Math.floor((Date.now() - from.getTime()) / 1000)
  if (secs < 60) return 'agora'
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  const rem   = mins % 60
  return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`
}

function updateElapsed(): void {
  elapsed.value = formatElapsed(tabInfo.value?.connectedAt)
}

function clearPendingRefits(): void {
  pendingRefitTimers.forEach((timer) => clearTimeout(timer))
  pendingRefitTimers = []
}

function scheduleRefit(): void {
  clearPendingRefits()
  const delays = [0, 80, 220, 500]
  delays.forEach((delay) => {
    const timer = setTimeout(() => fit(), delay)
    pendingRefitTimers.push(timer)
  })
}

function onTerminalWheel(event: WheelEvent): void {
  if (!props.visible || !event.ctrlKey || event.deltaY === 0) return
  event.preventDefault()
  const previous = termSettings.fontSize
  setFontSize(previous + (event.deltaY < 0 ? 1 : -1))
  if (termSettings.fontSize === previous) return
  zoomFeedback.value = `${termSettings.fontSize}px`
  if (zoomFeedbackTimer) clearTimeout(zoomFeedbackTimer)
  zoomFeedbackTimer = setTimeout(() => { zoomFeedback.value = '' }, 900)
  scheduleRefit()
}

watch(hostName,    (name)  => { if (name) emit('connected', name) })
watch(sessionId,   (value) => emit('sessionChange', value))
watch(status,      (s)     => {
  emit('statusChange', s)
})
watch(error,       (value) => emit('errorChange', value))
watch(errorCode,   (value) => emit('errorCodeChange', value))
watch(latency,     (ms)    => { if (ms !== null) emit('latencyChange', ms) })
watch(tunnelState, (state) => emit('tunnelsChange', state), { deep: true })
watch(connectionMethod, (method) => emit('connectionRouteChange', method, agentName.value))
watch(hostKeyChallenge, (challenge) => {
  if (challenge) emit('hostKeyVerificationRequired', challenge)
})
watch(credentialsChallenge, (challenge) => {
  if (challenge) emit('credentialsRequired', challenge)
})
watch(savePasswordOffer, (offer) => {
  if (offer) emit('savePasswordOffer', offer)
})
watch(outputVersion, () => {
  emit('output', latestOutputChunk.value)
  if (lastSubmittedCommand.value) { sessionEntityIndex.observe(lastSubmittedCommand.value, latestOutputChunk.value); sessionEntityVersion.value += 1 }
  const exitCode = oscCommandTracker.consume(latestOutputChunk.value)
  if (exitCode !== null && pendingSuccessfulHistoryValue) {
    if (exitCode === 0 && autocompleteHistoryScope().userId > 0) {
      recordTerminalAutocompleteHistory(autocompleteHistoryScope(), pendingSuccessfulHistoryValue)
      recentAutocompleteValues.value = readTerminalAutocompleteHistory(autocompleteHistoryScope()).slice(0, 8)
    }
    pendingSuccessfulHistoryValue = null
  }
})

// Quando o painel se torna visível pela primeira vez, garante dimensões corretas
// antes de conectar — v-show mantém o elemento no DOM mas com display:none,
// então o fit retorna 0 colunas se chamado enquanto o painel está oculto.
// Chama focus() aqui (e não antes) para garantir que o container já está visível.
let connected = false
watch(() => props.visible, (visible) => {
  if (visible) {
    void nextTick(() => {
      requestAnimationFrame(() => {
        fit()
        scheduleRefit()
        if (!connected) {
          connected = true
          void connectWithJira()
        }
        if (termStore.activeId === props.tabId) focus()
      })
    }).catch(reportTerminalUiError)
  }
})

// Explicit file-utility request: use the normal authorization flow without taking focus.
watch(() => props.connectInBackground, requested => {
  if (requested && !connected) {
    connected = true
    void connectWithJira()
  }
})

// Inicia timer de elapsed quando conecta
watch(status, (s) => {
  autocompleteRequestVersion += 1
  showInlineAutocomplete.value = false
  clearRemotePathAutocomplete({ tenantId: authStore.user?.tenantId ?? 0, hostId: props.hostId, sessionId: sessionId.value })
  cancelRemoteAutocomplete()
  remoteAutocompleteItems.value = []
  remoteAutocompleteState.value = 'idle'
  remoteAutocompleteDirectory.value = null
  remoteAutocompleteState.value = 'idle'
  remoteAutocompleteDirectory.value = null
  if (s === 'connected') {
    void nextTick(() => scheduleRefit()).catch(reportTerminalUiError)
    updateElapsed()
    elapsedTimer = setInterval(updateElapsed, 30_000)
  } else {
    sessionEntityIndex.clear(); sessionEntityVersion.value += 1; lastSubmittedCommand.value = ''; oscCommandTracker.reset(); pendingSuccessfulHistoryValue = null
    if (elapsedTimer) { clearInterval(elapsedTimer); elapsedTimer = null }
  }
})

function autocompleteScope(): { tenantId: number; hostId: number; sessionId: number | null; } {
  return { tenantId: authStore.user?.tenantId ?? 0, hostId: props.hostId, sessionId: sessionId.value }
}

function autocompleteHistoryScope(): { userId: number; tenantId: number; hostId: number; } {
  return { userId: Number(authStore.user?.id ?? 0), tenantId: authStore.user?.tenantId ?? 0, hostId: props.hostId }
}

function cancelRemoteAutocomplete(): void {
  if (remoteAutocompleteTimer) clearTimeout(remoteAutocompleteTimer)
  remoteAutocompleteTimer = null
  remoteAutocompleteController?.abort()
  remoteAutocompleteController = null
}

function invalidatesRemotePathCache(command: string): boolean {
  return /^\s*(mkdir|rmdir|rm|mv|cp|touch|install|ln)\b/.test(command)
}

function onTerminalInputChange(value: string, cursor = value.length, reliable = true): void {
  fullAutocompleteInput = value
  autocompleteInputCursor = cursor
  const previousValue = currentInput.value
  currentInputHasSuffix.value = reliable && cursor < value.length
  currentInput.value = reliable ? value.slice(0, cursor) : ''
  autocompleteForced.value = false
  autocompleteIndex.value = 0
  const requestVersion = ++autocompleteRequestVersion
  cancelRemoteAutocomplete()
  remoteAutocompleteItems.value = []
  remoteAutocompleteState.value = 'idle'
  remoteAutocompleteDirectory.value = null
  if (!currentInput.value && invalidatesRemotePathCache(previousValue)) clearRemotePathAutocomplete(autocompleteScope())
  if (!reliable || !props.autocompleteEnabled || currentInput.value.length < 2) {
    showInlineAutocomplete.value = false
    return
  }
  if (autocompleteItems.value.length) openInlineAutocomplete()
  else showInlineAutocomplete.value = false
  const query = currentInput.value
  if (!canSuggestRemotePaths(query)) return
  remoteAutocompleteState.value = 'loading'
  openInlineAutocomplete()
  remoteAutocompleteTimer = setTimeout(() => { void (async (): Promise<void> => {
    remoteAutocompleteTimer = null
    const controller = new AbortController()
    remoteAutocompleteController = controller
    const timeout = setTimeout(() => {
      controller.abort()
      // Do not depend on the HTTP adapter settling the aborted promise: some
      // browsers keep it pending while the backend is still opening SFTP.
      if (requestVersion === autocompleteRequestVersion && currentInput.value === query) {
        remoteAutocompleteState.value = 'error'
        remoteAutocompleteDirectory.value = null
        openInlineAutocomplete()
        void nextTick(updateAutocompletePosition)
      }
    }, REMOTE_AUTOCOMPLETE_TIMEOUT_MS)
    try {
      const selectedValue = autocompleteItems.value[autocompleteIndex.value]?.value
      const result = await suggestRemotePathsDetailed({ ...autocompleteScope(), line: query, currentDirectory: currentDirectory.value, signal: controller.signal })
      if (requestVersion !== autocompleteRequestVersion || currentInput.value !== query) return
      if (controller.signal.aborted) {
        remoteAutocompleteState.value = 'error'
        remoteAutocompleteDirectory.value = null
        await nextTick(updateAutocompletePosition)
        return
      }
      remoteAutocompleteItems.value = result.items
      remoteAutocompleteState.value = result.state
      remoteAutocompleteDirectory.value = result.directory
      await nextTick()
      if (selectedValue) {
        const preservedIndex = autocompleteItems.value.findIndex((item) => item.value === selectedValue)
        if (preservedIndex >= 0) autocompleteIndex.value = preservedIndex
      }
      if (autocompleteItems.value.length) {
        if (!showInlineAutocomplete.value) openInlineAutocomplete()
        else updateAutocompletePosition()
      } else openInlineAutocomplete()
    } catch {
      if (requestVersion === autocompleteRequestVersion) {
        remoteAutocompleteItems.value = []
        remoteAutocompleteState.value = 'error'
        openInlineAutocomplete()
      }
    } finally {
      clearTimeout(timeout)
      if (remoteAutocompleteController === controller) remoteAutocompleteController = null
    }
  })().catch(reportTerminalUiError) }, REMOTE_AUTOCOMPLETE_DEBOUNCE_MS)
}

function updateAutocompletePosition(): void {
  const container = terminalContainerEl.value
  const popup = autocompletePopupEl.value
  if (!container || !popup) return
  autocompletePosition.value = positionTerminalAutocomplete({
    anchor: autocompleteAnchor.value,
    containerWidth: container.clientWidth,
    containerHeight: container.clientHeight,
    popupWidth: 320,
    popupHeight: popup.offsetHeight,
  })
}

// Footer wrapping, translations and history controls can change popup height
// without changing either the terminal size or the number of suggestions.
watch(autocompletePopupEl, (popup, _previous, onCleanup) => {
  if (!popup) return
  const observer = new ResizeObserver(() => updateAutocompletePosition())
  observer.observe(popup)
  onCleanup(() => observer.disconnect())
})

function openInlineAutocomplete(): void {
  if (!props.autocompleteEnabled || (!autocompleteItems.value.length && remoteAutocompleteState.value === 'idle')) return
  const anchor = getCursorAnchor()
  autocompleteAnchor.value = anchor ?? { left: 16, top: 40, cellHeight: 18 }
  autocompleteIndex.value = 0
  showInlineAutocomplete.value = true
  void nextTick(updateAutocompletePosition)
}

function closeInlineAutocomplete(): void {
  autocompleteRequestVersion += 1
  cancelRemoteAutocomplete()
  showInlineAutocomplete.value = false
  remoteAutocompleteState.value = 'idle'
  focus()
}

function retryRemoteAutocomplete(): void {
  clearRemotePathAutocomplete(autocompleteScope())
  onTerminalInputChange(fullAutocompleteInput, autocompleteInputCursor)
  focus()
}

function toggleAutocompleteHistory(event: Event): void {
  rememberAutocompleteHistory.value = (event.target as HTMLInputElement).checked
  setTerminalAutocompleteHistoryEnabled(autocompleteHistoryScope(), rememberAutocompleteHistory.value)
  recentAutocompleteValues.value = readTerminalAutocompleteHistory(autocompleteHistoryScope())
  pendingSuccessfulHistoryValue = null
  focus()
}

function clearAutocompleteHistory(): void {
  clearTerminalAutocompleteHistory(autocompleteHistoryScope())
  recentAutocompleteValues.value = []
  pendingSuccessfulHistoryValue = null
  focus()
}

watch([showInlineAutocomplete, activeAutocompleteId], () => {
  const input = terminalEl.value?.querySelector('textarea')
  if (!input) return
  if (showInlineAutocomplete.value) {
    input.setAttribute('aria-controls', `terminal-autocomplete-list-${props.tabId}`)
    input.setAttribute('aria-autocomplete', 'list')
    if (activeAutocompleteId.value) input.setAttribute('aria-activedescendant', activeAutocompleteId.value)
    else input.removeAttribute('aria-activedescendant')
  } else {
    input.removeAttribute('aria-controls'); input.removeAttribute('aria-autocomplete'); input.removeAttribute('aria-activedescendant')
  }
}, { flush: 'post' })

function acceptInlineCompletion(item: TerminalCompletion): void {
  // The remote readline buffer can diverge briefly from the local input model
  // after cursor movement or a late printable byte. Replacing path lines avoids
  // preserving an orphan character inside a completed remote path.
  const insertion = terminalCompletionInsertion(currentInput.value, item.value, item.source === 'path' || currentInputHasSuffix.value)
  if (insertion) sendText(insertion)
  autocompleteRequestVersion += 1; cancelRemoteAutocomplete()
  if ((item.source ?? 'command') === 'command' && rememberAutocompleteHistory.value) {
    recentAutocompleteValues.value = [item.value, ...recentAutocompleteValues.value.filter((value) => value !== item.value)].slice(0, 8)
    if (item.persistable) pendingSuccessfulHistoryValue = item.value
  }
  currentInput.value = item.value
  currentInputHasSuffix.value = false
  if (item.resourceType === 'directory') {
    showInlineAutocomplete.value = true
    onTerminalInputChange(item.value)
  } else {
    showInlineAutocomplete.value = false
    remoteAutocompleteState.value = 'idle'
  }
  focus()
}

onMounted(() => {
  rememberAutocompleteHistory.value = terminalAutocompleteHistoryEnabled(autocompleteHistoryScope())
  if (autocompleteHistoryScope().userId > 0) recentAutocompleteValues.value = readTerminalAutocompleteHistory(autocompleteHistoryScope())
  void document.fonts?.ready.then(() => scheduleRefit())
  if (terminalContainerEl.value) {
    containerResizeObserver = new ResizeObserver(() => {
      scheduleRefit()
      if (showInlineAutocomplete.value) void nextTick(updateAutocompletePosition)
    })
    containerResizeObserver.observe(terminalContainerEl.value)
  }
  if (terminalEl.value) {
    mount(terminalEl.value, {
      endedActions: props.endedActions,
      endedActionsHint: endedActionsHintText,
      onOpenSearch: () => {
        if (props.visible) toggleSearch()
      },
      onShortcutKey: (event) => {
        if (!props.visible) return false
        if (sessionEnded.value && !event.ctrlKey && !event.altKey && !event.metaKey && !event.repeat && !event.isComposing && /^[a-z]$/i.test(event.key)) {
          event.preventDefault()
          event.stopImmediatePropagation()
          // Só R/E/X/S agem; as demais letras são ignoradas para não fechar a aba por engano.
          runEndedAction(event.key.toLowerCase())
          return true
        }
        const plainKey = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
        if (plainKey && event.key === 'Escape' && (showInlineAutocomplete.value || remoteAutocompleteState.value === 'loading')) {
          closeInlineAutocomplete(); event.preventDefault(); event.stopImmediatePropagation(); return true
        }
        if (showInlineAutocomplete.value && plainKey) {
          const consume = (): boolean => { event.preventDefault(); event.stopImmediatePropagation(); return true }
          if (event.key === 'Escape') { closeInlineAutocomplete(); return consume() }
          if (!autocompleteItems.value.length) return false
          if (event.key === 'ArrowDown') { autocompleteIndex.value = (autocompleteIndex.value + 1) % autocompleteItems.value.length; return consume() }
          if (event.key === 'ArrowUp') { autocompleteIndex.value = (autocompleteIndex.value - 1 + autocompleteItems.value.length) % autocompleteItems.value.length; return consume() }
          if ((event.key === 'Tab' || event.key === 'Enter' || event.key === 'ArrowRight') && autocompleteItems.value[autocompleteIndex.value]) {
            acceptInlineCompletion(autocompleteItems.value[autocompleteIndex.value])
            return consume()
          }
        }
        if (props.autocompleteEnabled && isTerminalAutocompleteShortcut(event) && !isSnippetShortcutEvent(event)) {
          autocompleteForced.value = true
          openInlineAutocomplete()
          return true
        }
        if (isSnippetShortcutEvent(event)) {
          emit('snippetQuickPickerRequested')
          return true
        }
        if (isHostSwitcherShortcutEvent(event)) {
          emit('hostSwitcherRequested')
          return true
        }
        return false
      },
      onConfirmMultilinePaste: (text) => confirmMultilinePaste(text),
      onInputChange: onTerminalInputChange,
      onCommandSubmitted: (command) => {
        lastSubmittedCommand.value = command
        if (pendingSuccessfulHistoryValue && pendingSuccessfulHistoryValue.trim() !== command.trim()) pendingSuccessfulHistoryValue = null
      },
    })
    // Ordinary tabs wait until visible; file utilities may explicitly connect a hidden tab.
    if (props.connectInBackground && !props.visible) {
      connected = true
      void connectWithJira()
    }
    if (props.visible) {
      void nextTick(() => {
        requestAnimationFrame(() => {
          fit()
          scheduleRefit()
          connected = true
          void connectWithJira()
          focus()
        })
      }).catch(reportTerminalUiError)
    }
  }
})

onUnmounted(() => {
  clearPendingRefits()
  containerResizeObserver?.disconnect()
  containerResizeObserver = null
  disconnect()
  if (elapsedTimer) clearInterval(elapsedTimer)
  if (zoomFeedbackTimer) clearTimeout(zoomFeedbackTimer)
})

// ── Modo cópia (seleção nativa do browser) ─────────────────────────────────

function openCopyMode(): void {
  copyModeText.value = getBufferText()
  setDisableStdin(true)
  showCopyMode.value = true
  void nextTick(() => {
    if (copyModeEl.value) {
      copyModeEl.value.scrollTop = copyModeEl.value.scrollHeight
      copyModeEl.value.focus()
    }
  }).catch(reportTerminalUiError)
}

function closeCopyMode(): void {
  showCopyMode.value = false
  setDisableStdin(false)
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.tagName === 'INPUT'
    || target.tagName === 'TEXTAREA'
    || target.isContentEditable
    || !!target.closest('input, textarea, [contenteditable="true"]')
}

function countMeaningfulLines(text: string): number {
  const normalized = trimTrailingCharacters(text.replace(/\r\n/g, '\n').replace(/\r/g, '\n'), '\n')
  if (!normalized) return 0
  return normalized.split('\n').length
}

function confirmMultilinePaste(text: string): boolean {
  const lines = countMeaningfulLines(text)
  if (lines <= 1) return true
  if (termSettings.multilinePasteMode === 'never') return true
  if (termSettings.multilinePasteMode === 'more-than-5' && lines <= 5) return true
  return window.confirm(t('terminal.multilinePaste.confirm', { lines }))
}

async function pasteFromClipboard(): Promise<void> {
  if (status.value !== 'connected' || showCopyMode.value) return
  try {
    const text = await navigator.clipboard.readText()
    if (!text) return
    if (!confirmMultilinePaste(text)) return
    sendText(text)
    focus()
  } catch {
    // Silently ignore denied clipboard reads.
  }
}

function onTerminalMouseDown(event: MouseEvent): void {
  if (event.button !== 1 || !props.visible || !termSettings.middleClickPasteEnabled || showCopyMode.value) return
  // Aplicativos TUI (vim/tmux/htop) dependem do protocolo de mouse remoto.
  if (isMouseTrackingEnabled()) return
  event.preventDefault()
  event.stopPropagation()
  void pasteFromClipboard()
}

function onTerminalContextMenu(event: MouseEvent): void {
  if (!props.visible || showCopyMode.value) return
  if (termSettings.rightClickMode === 'browser-menu') return
  if (termSettings.rightClickMode === 'default') return
  if (termSettings.rightClickMode === 'host-switcher') {
    event.preventDefault()
    emit('hostSwitcherRequested')
    return
  }
  event.preventDefault()
  void pasteFromClipboard()
}

// ── Busca ──────────────────────────────────────────────────────────────────

function toggleSearch(): void {
  showSearch.value = !showSearch.value
  if (!showSearch.value) {
    searchQuery.value = ''
  } else {
    void nextTick(() => searchInputEl.value?.focus()).catch(reportTerminalUiError)
  }
}

function onSearchKey(e: KeyboardEvent): void {
  if (e.key === 'Enter') {
    if (e.shiftKey) searchPrev(searchQuery.value)
    else searchNext(searchQuery.value)
  } else if (e.key === 'Escape') {
    toggleSearch()
  }
}

// ── Atalhos globais ────────────────────────────────────────────────────────
// Ctrl+F / Cmd+F são interceptados pelo customKeyEventHandler do xterm (não chegam aqui).
// Este listener cobre atalhos fora do foco do terminal e o Ctrl+Shift+F legado.

function onGlobalKey(e: KeyboardEvent): void {
  if (!props.visible) return
  if (isEditableTarget(e.target)) return
  if (showCopyMode.value && e.key === 'Escape') { closeCopyMode(); return }
  // Busca: Ctrl+F (Win/Linux fora do xterm), Cmd+F (Mac fora do xterm), Ctrl+Shift+F (legado)
  const isFind = (e.ctrlKey && !e.metaKey && e.key === 'f' && !e.shiftKey) ||
                 (e.metaKey && !e.ctrlKey && e.key === 'f' && !e.shiftKey) ||
                 (e.ctrlKey && e.shiftKey && e.key === 'F')
  if (isFind) { e.preventDefault(); toggleSearch(); return }
  if (e.ctrlKey && e.shiftKey && (e.key === '=' || e.key === '+')) { e.preventDefault(); setFontSize(termSettings.fontSize + 1) }
  if (e.ctrlKey && e.shiftKey && e.key === '-') { e.preventDefault(); setFontSize(termSettings.fontSize - 1) }
}

onMounted(()   => window.addEventListener('keydown', onGlobalKey))
onUnmounted(() => { window.removeEventListener('keydown', onGlobalKey); stopJiraPolicyRefresh(); cancelRemoteAutocomplete(); if (outputSaveFeedbackTimer) clearTimeout(outputSaveFeedbackTimer) })

watch(() => termSettings.fontSize, () => { if (showInlineAutocomplete.value) void nextTick(updateAutocompletePosition) })
watch(() => autocompleteItems.value.length, () => { if (showInlineAutocomplete.value) void nextTick(updateAutocompletePosition) })
watch(() => props.autocompleteEnabled, (enabled) => { if (!enabled) closeInlineAutocomplete() })

defineExpose({
  getAiAnchor: (): { left: number; top: number; cellHeight: number; viewport: { left: number; top: number; width: number; height: number; }; } => {
    const rect = terminalEl.value?.getBoundingClientRect()
    const anchor = getCursorAnchor()
    return { left: anchor?.left ?? 16, top: anchor?.top ?? 40, cellHeight: anchor?.cellHeight ?? 18, viewport: { left: rect?.left ?? 0, top: rect?.top ?? 0, width: rect?.width ?? window.innerWidth, height: rect?.height ?? window.innerHeight } }
  },
  canInsertAiCommand,
  reconnect,
  status,
  error,
  errorCode,
  sendText,
  sendSnippetText,
  sendSecretText,
  sendCredentialsResponse,
  dismissSavePasswordOffer,
  fit,
  focus,
  getSessionId: (): number | null => sessionId.value,
  getBufferText: (): string => getBufferText(),
  getSelectionText: (): string => getSelectionText(),
} satisfies Omit<TerminalPaneHandle, 'status' | 'error' | 'errorCode'> & { status: typeof status; error: typeof error; errorCode: typeof errorCode })

function reportTerminalUiError(error: unknown): void {
  console.error('Falha ao atualizar a interface do terminal.', error)
}
</script>

<template>
  <NModal
    :show="jiraTicketModalVisible"
    :mask-closable="false"
    @esc="cancelJiraTicket"
  >
    <NCard
      title="Informe o ticket do atendimento"
      class="w-[min(92vw,460px)]"
      :bordered="false"
      role="dialog"
      aria-modal="true"
    >
      <NText
        depth="3"
        class="block mb-3"
      >
        Este ambiente exige um ticket Jira válido antes de iniciar a sessão SSH. Reconexões e abas duplicadas reutilizam o mesmo atendimento.
      </NText>
      <label
        class="block text-sm font-medium text-gray-200 mb-1"
        :for="`jira-ticket-${tabId}`"
      >Chave do ticket Jira</label>
      <NInput
        :id="`jira-ticket-${tabId}`"
        v-model:value="jiraTicketInput"
        autofocus
        placeholder="OPS-123"
        :disabled="jiraTicketValidating"
        @keyup.enter="confirmJiraTicket"
      />
      <NAlert
        v-if="jiraTicketError"
        type="error"
        class="mt-3"
        role="alert"
      >
        {{ jiraTicketError }}
      </NAlert>
      <div
        v-if="authStore.isAdmin && jiraPolicyEnabled && jiraBreakGlassEnabled"
        class="mt-4 border-t border-gray-700 pt-3"
        data-testid="jira-break-glass"
      >
        <NText
          depth="3"
          class="text-xs"
        >
          Se o Jira estiver indisponível, use o acesso emergencial somente com justificativa auditável.
        </NText>
        <NInput
          v-model:value="jiraBreakGlassReason"
          type="textarea"
          class="mt-2"
          placeholder="Justificativa do acesso emergencial"
          :maxlength="1000"
        />
        <NButton
          class="mt-2"
          type="warning"
          secondary
          :loading="jiraTicketValidating"
          @click="confirmJiraBreakGlass"
        >
          Usar break-glass
        </NButton>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2">
          <NButton
            :disabled="jiraTicketValidating"
            @click="cancelJiraTicket"
          >
            Cancelar
          </NButton>
          <NButton
            type="primary"
            :loading="jiraTicketValidating"
            @click="confirmJiraTicket"
          >
            Validar e conectar
          </NButton>
        </div>
      </template>
    </NCard>
  </NModal>
  <NModal
    v-model:show="jiraCloseModalVisible"
    :mask-closable="false"
  >
    <NCard
      title="Encerrar todo o atendimento?"
      class="w-[min(92vw,480px)]"
      :bordered="false"
      role="dialog"
      aria-modal="true"
    >
      <NText>Isso não apenas fecha a aba. O atendimento será marcado como encerrado e as ações Jira configuradas serão enfileiradas sem bloquear a sessão SSH.</NText>
      <NAlert
        v-if="jiraCloseResult"
        class="mt-3"
        :type="jiraCloseResult.startsWith('Não') ? 'error' : 'success'"
      >
        {{ jiraCloseResult }}
      </NAlert>
      <template #footer>
        <div class="flex justify-end gap-2">
          <NButton @click="jiraCloseModalVisible = false">
            Cancelar
          </NButton><NButton
            type="warning"
            :loading="jiraClosing"
            @click="closeJiraInteraction"
          >
            Encerrar atendimento
          </NButton>
        </div>
      </template>
    </NCard>
  </NModal>
  <div
    v-show="visible"
    class="flex flex-col h-full"
    @contextmenu.capture="onTerminalContextMenu"
  >
    <!-- ── Toolbar ─────────────────────────────────────────────────────── -->
    <div
      v-if="jiraPolicyEnabled && tabInfo?.jiraInteractionId"
      class="flex min-w-0 shrink-0 items-center gap-2 border-b border-blue-900/60 bg-blue-950/60 px-3 py-1.5 text-xs text-blue-200"
      data-testid="jira-interaction-banner"
    >
      <a
        v-if="tabInfo.jiraTicketUrl"
        :href="tabInfo.jiraTicketUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="font-mono font-semibold hover:underline"
      >{{ tabInfo.jiraTicketKey }}</a>
      <span
        v-else
        class="font-mono font-semibold"
      >{{ tabInfo.jiraTicketKey ?? 'BREAK-GLASS' }}</span>
      <span
        v-if="tabInfo.jiraTicketStatus"
        class="text-blue-400"
      >{{ tabInfo.jiraTicketStatus }}</span>
      <span
        v-if="tabInfo.jiraTicketSummary"
        class="min-w-0 flex-1 truncate"
        :title="tabInfo.jiraTicketSummary"
      >{{ tabInfo.jiraTicketSummary }}</span>
      <NButton
        class="shrink-0"
        size="tiny"
        text
        type="warning"
        data-testid="jira-close-interaction"
        @click="jiraCloseModalVisible = true"
      >
        Encerrar atendimento
      </NButton>
    </div>

    <div
      v-if="termSettings.showTerminalToolbar && !props.minimal"
      class="flex items-center gap-2 px-3 shrink-0 border-b border-gray-800"
      style="background:#18181c; height:36px;"
      data-terminal-pane-toolbar="true"
    >
      <NPopover
        v-if="activeHighlightRules.length"
        v-model:show="showHighlightControls"
        trigger="click"
        placement="bottom-start"
        :width="320"
        :style="{ maxWidth: 'calc(100vw - 24px)' }"
      >
        <template #trigger>
          <button
            ref="highlightTrigger"
            type="button"
            class="shrink-0 rounded px-2 py-1 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
            style="color:#d1d5db"
            data-terminal-action="highlights"
            :aria-expanded="showHighlightControls"
            :title="highlightWarning || matchedLineWarning || 'Destaques'"
            @keydown.esc.stop="closeHighlightControls"
          >
            {{ highlightWarning || matchedLineWarning ? 'Destaques · pausados' : 'Destaques' }} <span aria-hidden="true">▾</span>
          </button>
        </template>
        <section
          aria-label="Destaques de mensagens"
          data-terminal-highlight-controls="true"
          @keydown.esc.stop="closeHighlightControls"
        >
          <p class="mb-2 text-xs">
            Selecione uma regra para focar os destaques. Ocultar a barra mantém as cores no terminal.
          </p>
          <div
            class="flex max-h-48 flex-wrap gap-2 overflow-y-auto"
            aria-label="Regras de destaque"
          >
            <p
              v-if="highlightWarning || matchedLineWarning"
              role="status"
              class="mb-2 max-w-xs text-xs text-amber-300"
            >
              {{ highlightWarning || matchedLineWarning }}
            </p>
            <NButton
              v-for="rule in activeHighlightRules"
              :key="rule.id"
              size="tiny"
              :type="focusedHighlightRuleId === rule.id ? 'primary' : 'default'"
              :aria-pressed="focusedHighlightRuleId === rule.id"
              :title="rule.source === 'template' ? `Template: ${rule.templateName}` : 'Regra pessoal'"
              @click="focusHighlightRule(focusedHighlightRuleId === rule.id ? null : rule.id)"
            >
              {{ rule.name }} · {{ rule.source === 'template' ? rule.templateName : 'pessoal' }}
            </NButton>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <NButton
              v-if="focusedHighlightRuleId"
              size="tiny"
              @click="focusHighlightRule(null)"
            >
              Mostrar todos
            </NButton>
            <NButton
              size="tiny"
              @click="findHighlight(activeHighlightRules[0]); closeHighlightControls()"
            >
              Buscar próxima
            </NButton>
            <NButton
              size="tiny"
              :type="showHighlightMatches ? 'primary' : 'default'"
              @click="toggleHighlightMatches(); closeHighlightControls()"
            >
              {{ showHighlightMatches ? 'Voltar ao terminal' : 'Somente ocorrências' }}
            </NButton>
          </div>
        </section>
      </NPopover>


      <NSelect
        :value="termSettings.preset"
        :options="presetOptions"
        size="small"
        style="width:112px;"
        @update:value="(v) => applyTerminalPreset(v)"
      />

      <NSelect
        :value="termSettings.theme"
        :options="themeOptions"
        size="small"
        style="width:140px;"
        @update:value="(v) => setTheme(v)"
      />

      <div class="w-px h-4 bg-gray-700 shrink-0" />

      <!-- Fonte -->
      <div class="flex items-center gap-1">
        <NTooltip
          trigger="hover"
          placement="bottom"
        >
          <template #trigger>
            <NButton
              size="small"
              text
              style="color:#9ca3af;font-size:11px;font-weight:600;padding:0 4px;"
              @click="setFontSize(termSettings.fontSize - 1)"
            >
              A-
            </NButton>
          </template>
          Diminuir fonte ({{ shortcuts.fontDecrease }})
        </NTooltip>
        <NText style="font-size:11px;color:#6b7280;width:32px;text-align:center;">
          {{ termSettings.fontSize }}px
        </NText>
        <NTooltip
          trigger="hover"
          placement="bottom"
        >
          <template #trigger>
            <NButton
              size="small"
              text
              style="color:#9ca3af;font-size:13px;font-weight:600;padding:0 4px;"
              @click="setFontSize(termSettings.fontSize + 1)"
            >
              A+
            </NButton>
          </template>
          Aumentar fonte ({{ shortcuts.fontIncrease }})
        </NTooltip>
      </div>

      <div class="w-px h-4 bg-gray-700 shrink-0" />

      <NTooltip
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NButton
            size="small"
            text
            style="color:#9ca3af;"
            data-terminal-action="clear"
            @click="clear"
          >
            {{ $t('terminal.clear') }}
          </NButton>
        </template>
        Limpa o buffer do terminal sem encerrar a sessão
      </NTooltip>

      <NTooltip
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NButton
            size="small"
            text
            style="color:#9ca3af;"
            data-terminal-action="find"
            @click="toggleSearch"
          >
            {{ $t('terminal.find') }}
          </NButton>
        </template>
        Buscar no terminal ({{ shortcuts.find }})
      </NTooltip>

      <NTooltip
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NButton
            size="small"
            text
            style="color:#9ca3af;"
            data-terminal-action="copy-mode"
            @click="openCopyMode"
          >
            Texto
          </NButton>
        </template>
        Abrir buffer como texto — seleção nativa do browser
      </NTooltip>

      <NTooltip
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NButton
            size="small"
            text
            style="color:#9ca3af;"
            data-terminal-action="paste"
            @click="pasteFromClipboard"
          >
            Colar
          </NButton>
        </template>
        Colar do clipboard no terminal ({{ shortcuts.paste }})
      </NTooltip>

      <NTooltip
        v-if="!props.compact"
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NText
            class="hidden xl:block"
            style="font-size:11px;color:#6b7280;"
          >
            {{ $t('terminal.shortcutsHint', { copy: copyShortcutHint, paste: pasteShortcutHint, find: shortcuts.find }) }}
          </NText>
        </template>
        {{ $t('terminal.shortcutsHintTooltip') }}
      </NTooltip>

      <NPopover
        trigger="click"
        placement="bottom"
        style="max-width:320px;padding:0;"
      >
        <template #trigger>
          <NButton
            size="small"
            text
            style="color:#9ca3af;font-size:15px;padding:0 4px;"
            :aria-label="$t('terminal.shortcutsButton')"
          >
            ⌨
          </NButton>
        </template>
        <div class="terminal-shortcuts-popover">
          <div class="terminal-shortcuts-title">
            {{ $t('terminal.shortcutsTitle') }}
          </div>
          <div class="terminal-shortcuts-platform">
            {{ $t('terminal.shortcutsPlatform', { platform: detectedPlatformLabel }) }}
          </div>
          <div class="mt-3 space-y-1.5">
            <div
              v-for="shortcut in shortcutRows"
              :key="shortcut.label"
              class="terminal-shortcut-row"
              :class="{ 'is-disabled': !shortcut.enabled }"
            >
              <span>{{ shortcut.label }}</span>
              <kbd>{{ shortcut.enabled ? shortcut.value : $t('terminal.shortcutDisabled') }}</kbd>
            </div>
          </div>
          <div class="terminal-shortcuts-note">
            {{ $t('terminal.shortcutsTerminalNote') }}
          </div>
        </div>
      </NPopover>

      <!-- Info da conexão -->
      <NTooltip
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NButton
            size="small"
            text
            :style="showInfo ? 'color:#60a5fa;' : 'color:#9ca3af;'"
            data-terminal-action="info"
            @click="showInfo = !showInfo"
          >
            Info
          </NButton>
        </template>
        Detalhes da conexão
      </NTooltip>

      <NTooltip
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NButton
            size="small"
            text
            style="color:#4b5563;font-size:13px;padding:0 2px;"
            data-terminal-action="hide-toolbar"
            @click="setShowTerminalToolbar(false)"
          >
            ⊟
          </NButton>
        </template>
        {{ $t('terminal.toolbar.hide') }}
      </NTooltip>

      <div class="flex-1" />

      <NTooltip
        v-if="!props.compact && shouldShowRecommendedPreset"
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NButton
            size="small"
            text
            style="color:#60a5fa;"
            @click="applyTerminalPreset(platform)"
          >
            {{ $t('terminal.recommendedPresetShort', { platform: detectedPlatformLabel }) }}
          </NButton>
        </template>
        {{ $t('terminal.recommendedPresetTooltip', { platform: detectedPlatformLabel }) }}
      </NTooltip>

      <NTooltip
        v-if="status !== 'connected' && status !== 'connecting'"
        trigger="hover"
        placement="bottom"
      >
        <template #trigger>
          <NButton
            size="small"
            type="warning"
            @click="reconnect(hostId, props.connectionToken)"
          >
            ↺ Reconectar
          </NButton>
        </template>
        Reconectar ao host (sessão: {{ status }})
      </NTooltip>

      <div
        v-if="!props.compact"
        class="w-2 h-2 rounded-full shrink-0"
        :class="{
          'bg-green-400': status === 'connected',
          'bg-yellow-400': status === 'connecting',
          'bg-red-400': status === 'error' || status === 'closed',
          'bg-gray-500': status === 'idle',
        }"
      />
    </div>

    <!-- ── Info overlay ─────────────────────────────────────────────────── -->
    <div
      v-if="showInfo && tabInfo"
      class="flex items-center gap-6 px-4 py-2 border-b border-gray-800 text-xs shrink-0"
      style="background:#111113; color:#9ca3af;"
      data-terminal-info="true"
    >
      <span><span style="color:#6b7280;">Host:</span> {{ tabInfo.hostName }}</span>
      <span><span style="color:#6b7280;">Protocolo:</span> {{ $t(`hosts.protocols.${tabInfo.hostAccessProtocol ?? 'ssh'}`) }}</span>
      <span><span style="color:#6b7280;">IP:</span> {{ tabInfo.hostIp ?? '—' }}:{{ tabInfo.hostPort ?? '—' }}</span>
      <span v-if="tabInfo.hostAccessProtocol === 'ssh'"><span style="color:#6b7280;">Auth:</span> {{ tabInfo.hostAuthType === 'pem' ? '🔑 PEM' : tabInfo.hostAuthType === 'pem_password' ? '🔑+🔒 PEM + Senha' : '🔒 Senha' }}</span>
      <span><span style="color:#6b7280;">Sessão:</span> {{ elapsed || '—' }}</span>
      <button
        class="ml-auto text-gray-600 hover:text-white"
        @click="showInfo = false"
      >
        ✕
      </button>
    </div>

    <!-- ── Barra de busca ──────────────────────────────────────────────── -->
    <div
      v-if="showSearch"
      class="flex items-center gap-2 px-4 py-2 border-b border-gray-700 shrink-0"
      style="background:#18181c;"
      data-terminal-search-bar="true"
    >
      <NInput
        ref="searchInputEl"
        v-model:value="searchQuery"
        :placeholder="$t('terminal.searchPlaceholder')"
        size="small"
        clearable
        style="max-width:480px"
        @keydown="onSearchKey"
      />
      <NButton
        size="small"
        @click="searchPrev(searchQuery)"
      >
        ↑
      </NButton>
      <NButton
        size="small"
        @click="searchNext(searchQuery)"
      >
        ↓
      </NButton>
      <NButton
        size="small"
        text
        @click="toggleSearch"
      >
        ✕
      </NButton>
    </div>


    <!-- ── Terminal ────────────────────────────────────────────────────── -->
    <div
      ref="terminalContainerEl"
      class="flex-1 overflow-hidden relative select-none"
      data-terminal-container="true"
      :data-terminal-middle-click-paste="termSettings.middleClickPasteEnabled ? 'enabled' : 'disabled'"
      :data-terminal-cols="terminalMetrics.cols"
      :data-terminal-rows="terminalMetrics.rows"
      :data-terminal-width="terminalMetrics.width"
      :data-terminal-height="terminalMetrics.height"
      :data-terminal-resize-sent-at="terminalMetrics.lastResizeSentAt ?? ''"
      :data-terminal-autocomplete-enabled="props.autocompleteEnabled ? 'true' : 'false'"
      :data-terminal-ai-enabled="props.aiPrefixEnabled ? 'true' : 'false'"
      @mousedown.capture="onTerminalMouseDown"
      @wheel.capture="onTerminalWheel"
    >
      <div
        ref="terminalEl"
        class="absolute inset-0"
        :style="showCopyMode ? { pointerEvents: 'none' } : {}"
      />
      <div
        v-if="aiPrefixHint"
        data-testid="terminal-ai-shortcuts"
        class="absolute z-20 rounded border bg-[var(--na-surface)] p-2 text-xs text-[var(--na-text-strong)] pointer-events-none max-w-[calc(100%-16px)]"
        :style="{left:'8px',top: Math.max(8,aiHintAnchor.top - 48) + 'px'}"
        role="status"
      >
        {{ $t('terminal.ai.shortcuts') }}
      </div>
      <TerminalConnectionDiagnostic
        :status="status"
        :code="errorCode"
        :closed-reason="closedReason"
        :host-id="hostId"
        :session-id="sessionId"
        :suppressed="!!hostKeyChallenge || !!credentialsChallenge"
      />
      <div
        v-if="showHighlightMatches"
        class="absolute inset-0 z-20 overflow-auto bg-[#0b0b0d] p-3 font-mono text-sm text-gray-200"
        data-terminal-highlight-matches="true"
      >
        <div class="mb-3 flex items-center justify-between font-sans text-xs text-gray-400">
          <span>Ocorrências desde que o filtro foi ativado (máximo 200)</span><NButton
            size="tiny"
            @click="toggleHighlightMatches"
          >
            Voltar ao terminal
          </NButton>
        </div>
        <div
          v-if="!highlightMatchedLines.length"
          class="font-sans text-sm text-gray-500"
        >
          Aguardando novas ocorrências.
        </div>
        <div
          v-for="(line, index) in highlightMatchedLines"
          :key="index"
          class="mb-1 flex gap-2 border-b border-white/5 pb-1"
        >
          <span class="shrink-0 text-amber-300">{{ line.ruleNames.join(', ') }}</span><span class="whitespace-pre-wrap break-all">{{ line.text }}</span>
        </div>
      </div>

      <div
        v-if="showInlineAutocomplete"
        ref="autocompletePopupEl"
        data-testid="terminal-inline-autocomplete"
        :data-anchor-top="autocompleteAnchor.top"
        :data-anchor-cell-height="autocompleteAnchor.cellHeight"
        :data-placement="autocompletePosition.placement"
        class="absolute z-30 max-h-[min(20rem,calc(100%-1rem))] overflow-y-auto rounded-lg border border-blue-400/30 bg-[#111318]/95 shadow-2xl backdrop-blur"
        :style="{ left: `${autocompletePosition.left}px`, top: `${autocompletePosition.top}px`, width: `${autocompletePosition.width}px` }"
      >
        <div
          :id="`terminal-autocomplete-list-${tabId}`"
          role="listbox"
          :aria-label="$t('terminal.autocomplete.title')"
        >
          <button
            v-for="(item, index) in autocompleteItems"
            :id="`terminal-autocomplete-${tabId}-${index}`"
            :key="item.value"
            type="button"
            role="option"
            :aria-label="`${item.value}${index === autocompleteIndex ? ', ' + $t('terminal.autocomplete.selected') : ''}`"
            :aria-selected="index === autocompleteIndex"
            class="flex w-full items-start gap-3 px-3 py-2 text-left outline-hidden"
            :class="index === autocompleteIndex ? 'bg-blue-500/15' : 'hover:bg-white/5'"
            :title="item.value"
            tabindex="-1"
            @mousedown.prevent="acceptInlineCompletion(item)"
            @keydown.enter.prevent="acceptInlineCompletion(item)"
          >
            <span
              v-if="item.resourceType"
              class="shrink-0 text-sm"
              aria-hidden="true"
            >{{ item.resourceType === 'directory' ? '📁' : item.resourceType === 'symlink' ? '↗' : item.resourceType === 'command' ? '›_' : '📄' }}</span>
            <code class="min-w-0 flex-1 truncate text-sm">
              <span class="text-zinc-400">{{ terminalCompletionDisplayParts(currentInput, item.value).matched }}</span><span class="text-blue-200">{{ terminalCompletionDisplayParts(currentInput, item.value).remainder }}</span>
            </code>
            <span class="flex shrink-0 items-center gap-1 text-[10px] text-zinc-500">
              <span
                v-if="item.metadataLabel"
                class="font-mono text-zinc-600"
              >{{ item.metadataLabel }}</span>
              <span>{{ index === autocompleteIndex ? 'Tab' : recentAutocompleteValues.includes(item.value) ? $t('terminal.autocomplete.recent') : item.resourceType === 'directory' ? $t('terminal.autocomplete.directory') : item.resourceType === 'file' ? $t('terminal.autocomplete.file') : $t(`terminal.autocomplete.sources.${item.source ?? 'command'}`) }}</span>
            </span>
          </button>
        </div>
        <div
          role="status"
          :data-autocomplete-state="remoteAutocompleteState"
          class="flex items-center justify-between gap-2 border-t border-white/5 px-3 py-1.5 text-[11px] text-zinc-300"
        >
          <span style="color:#d4d4d8">{{ remoteAutocompleteState !== 'idle' && remoteAutocompleteState !== 'ready' ? $t(`terminal.autocomplete.remote.${remoteAutocompleteState}`) : $t('terminal.autocomplete.navigationHint') }}</span><span
            v-if="remoteAutocompleteDirectory || autocompleteItems[autocompleteIndex]?.contextLabel"
            class="max-w-[45%] truncate"
            style="color:#d4d4d8"
          >{{ remoteAutocompleteDirectory || autocompleteItems[autocompleteIndex]?.contextLabel }}</span>
        </div>
        <div class="flex flex-wrap gap-3 px-3 pb-2 text-xs text-zinc-300">
          <label
            class="flex items-center gap-1"
            style="color:#d4d4d8"
          ><input
            type="checkbox"
            :checked="rememberAutocompleteHistory"
            @change="toggleAutocompleteHistory"
          >{{ $t('terminal.autocomplete.rememberHistory') }}</label>
          <button
            v-if="remoteAutocompleteState === 'error'"
            type="button"
            class="underline focus-visible:outline"
            style="color:#d4d4d8"
            @mousedown.prevent
            @click="retryRemoteAutocomplete"
          >
            {{ $t('terminal.autocomplete.retry') }}
          </button>
          <NPopconfirm
            v-if="recentAutocompleteValues.length"
            @positive-click="clearAutocompleteHistory"
          >
            <template #trigger>
              <button
                type="button"
                class="underline focus-visible:outline"
                style="color:#d4d4d8"
                @mousedown.prevent
              >
                {{ $t('terminal.autocomplete.clearHistory') }}
              </button>
            </template>
            {{ $t('terminal.autocomplete.clearHistoryConfirm') }}
          </NPopconfirm>
        </div>
      </div>

      <div
        v-if="zoomFeedback"
        class="absolute top-2 left-1/2 -translate-x-1/2 rounded px-2 py-1 text-xs text-white"
        style="z-index:20;background:rgba(17,24,39,.88);border:1px solid rgba(255,255,255,.16);"
        role="status"
        aria-live="polite"
        data-terminal-zoom-feedback="true"
      >
        Zoom do terminal: {{ zoomFeedback }}
      </div>

      <!-- Ações da sessão encerrada: sempre visíveis, com ou sem barra de ferramentas -->
      <Transition name="fade">
        <div
          v-if="sessionEnded && !endedActionsDismissed && !showCopyMode"
          class="absolute bottom-3 right-3 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-gray-200"
          style="background:rgba(24,24,28,0.9);backdrop-filter:blur(4px);z-index:11;border:1px solid rgba(255,255,255,0.1);"
          role="group"
          :aria-label="t('terminal.endedActions.label')"
          data-terminal-ended-actions="true"
          @mousedown.stop
        >
          <span
            class="mr-1 font-medium"
            :class="status === 'error' ? 'text-red-300' : 'text-amber-300'"
          >
            {{ status === 'error' ? t('terminal.endedActions.failed') : t('terminal.endedActions.ended') }}
          </span>
          <NButton
            size="tiny"
            type="warning"
            data-terminal-ended-action="reconnect"
            @click="reconnect(hostId, props.connectionToken)"
          >
            ↺ {{ t('terminal.endedActions.reconnect') }}&nbsp;<kbd class="opacity-70">R</kbd>
          </NButton>
          <NButton
            v-if="canEditCredentials"
            size="tiny"
            secondary
            data-terminal-ended-action="edit-credentials"
            @click="emit('editCredentials')"
          >
            🔑 {{ t('terminal.endedActions.editCredentials') }}&nbsp;<kbd class="opacity-70">E</kbd>
          </NButton>
          <NTooltip
            trigger="hover"
            placement="top"
          >
            <template #trigger>
              <NButton
                size="tiny"
                secondary
                data-terminal-ended-action="save-output"
                @click="saveOutputToFile"
              >
                {{ t('terminal.endedActions.save') }}&nbsp;<kbd class="opacity-70">S</kbd>
              </NButton>
            </template>
            {{ t('terminal.endedActions.localOnly') }}
          </NTooltip>
          <NButton
            size="tiny"
            secondary
            data-terminal-ended-action="close"
            @click="emit('closeEnded')"
          >
            {{ t('terminal.endedActions.close') }}&nbsp;<kbd class="opacity-70">X</kbd>
          </NButton>
          <NButton
            size="tiny"
            text
            style="color:#9ca3af;padding:0 4px;"
            :aria-label="t('terminal.endedActions.dismiss')"
            :title="t('terminal.endedActions.dismiss')"
            data-terminal-ended-action="dismiss"
            @click="endedActionsDismissed = true"
          >
            ✕
          </NButton>
          <span
            v-if="outputSaveFeedback"
            class="basis-full text-[11px] text-gray-300"
            role="status"
            data-terminal-ended-feedback="true"
          >{{ outputSaveFeedback }}</span>
        </div>
      </Transition>

      <!-- Floating controls when toolbar is hidden -->
      <Transition name="fade">
        <div
          v-if="!termSettings.showTerminalToolbar && !showCopyMode"
          class="absolute top-2 right-2 flex items-center gap-1 rounded px-1.5 py-0.5"
          style="background:rgba(24,24,28,0.75);backdrop-filter:blur(4px);z-index:10;border:1px solid rgba(255,255,255,0.06);"
          data-terminal-floating-controls="true"
        >
          <NTooltip
            v-if="status !== 'connected' && status !== 'connecting'"
            trigger="hover"
            placement="bottom"
          >
            <template #trigger>
              <NButton
                size="small"
                type="warning"
                style="height:20px;font-size:11px;padding:0 6px;"
                @click="reconnect(hostId, props.connectionToken)"
              >
                ↺
              </NButton>
            </template>
            Reconectar ao host (sessão: {{ status }})
          </NTooltip>
          <NTooltip
            trigger="hover"
            placement="bottom"
          >
            <template #trigger>
              <NButton
                size="small"
                text
                style="color:#6b7280;font-size:12px;padding:0 2px;height:20px;"
                data-terminal-action="show-toolbar"
                @click="setShowTerminalToolbar(true)"
              >
                ⊞
              </NButton>
            </template>
            {{ $t('terminal.toolbar.show') }}
          </NTooltip>
          <NPopover
            trigger="click"
            placement="bottom-end"
            style="max-width:320px;padding:0;"
          >
            <template #trigger>
              <NButton
                size="small"
                text
                style="color:#6b7280;font-size:13px;padding:0 2px;height:20px;"
                :aria-label="$t('terminal.shortcutsButton')"
              >
                ⌨
              </NButton>
            </template>
            <div class="terminal-shortcuts-popover">
              <div class="terminal-shortcuts-title">
                {{ $t('terminal.shortcutsTitle') }}
              </div>
              <div class="terminal-shortcuts-platform">
                {{ $t('terminal.shortcutsPlatform', { platform: detectedPlatformLabel }) }}
              </div>
              <div class="mt-3 space-y-1.5">
                <div
                  v-for="shortcut in shortcutRows"
                  :key="`floating-${shortcut.label}`"
                  class="terminal-shortcut-row"
                  :class="{ 'is-disabled': !shortcut.enabled }"
                >
                  <span>{{ shortcut.label }}</span>
                  <kbd>{{ shortcut.enabled ? shortcut.value : $t('terminal.shortcutDisabled') }}</kbd>
                </div>
              </div>
              <div class="terminal-shortcuts-note">
                {{ $t('terminal.shortcutsTerminalNote') }}
              </div>
            </div>
          </NPopover>
        </div>
      </Transition>

      <!-- Scroll to bottom -->
      <Transition name="fade">
        <button
          v-if="isScrolledUp && !showCopyMode"
          class="absolute bottom-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-sm shadow-lg transition-opacity"
          style="background:#3b82f6;color:#fff;border:none;cursor:pointer;"
          :title="$t('terminal.scrollToBottom')"
          @click="scrollToBottom"
        >
          ↓
        </button>
      </Transition>

      <!-- Modo cópia: buffer como texto nativo selecionável -->
      <Transition name="fade">
        <div
          v-if="showCopyMode"
          class="absolute inset-0 flex flex-col"
          :style="{ background: currentThemeColors().background, userSelect: 'text', cursor: 'text', zIndex: 1001 }"
          data-terminal-copy-mode="true"
        >
          <div
            class="flex items-center gap-2 px-3 py-1 shrink-0 border-b"
            style="border-color:#ffffff18; background:#ffffff08;"
          >
            <span style="font-size:11px; color:#6b7280;">Modo texto — selecione e copie normalmente</span>
            <button
              class="ml-auto text-xs px-2 py-0.5 rounded"
              style="background:#3b82f6;color:#fff;border:none;cursor:pointer;"
              data-terminal-action="close-copy-mode"
              @click="closeCopyMode"
            >
              ✕ Fechar
            </button>
          </div>
          <pre
            ref="copyModeEl"
            tabindex="0"
            class="flex-1 overflow-auto p-3 m-0 select-text focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400"
            :style="{
              fontFamily: 'Menlo, Monaco, Courier New, monospace',
              fontSize: termSettings.fontSize + 'px',
              color: currentThemeColors().foreground,
              background: 'transparent',
              whiteSpace: 'pre',
              cursor: 'text',
              border: 'none',
            }"
          >{{ copyModeText }}</pre>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.15s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.terminal-shortcuts-popover {
  width: 300px;
  padding: 12px;
  color: #d1d5db;
  background: #111113;
}

.terminal-shortcuts-title {
  font-size: 12px;
  font-weight: 600;
  color: #f9fafb;
}

.terminal-shortcuts-platform,
.terminal-shortcuts-note {
  margin-top: 4px;
  font-size: 11px;
  color: #6b7280;
}

.terminal-shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
}

.terminal-shortcut-row.is-disabled {
  color: #6b7280;
}

.terminal-shortcut-row kbd {
  flex-shrink: 0;
  border: 1px solid #374151;
  border-radius: 5px;
  background: #18181c;
  padding: 2px 6px;
  color: #e5e7eb;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  line-height: 1.2;
}

.terminal-shortcut-row.is-disabled kbd {
  color: #6b7280;
}

/* O terminal normal deve usar a seleção do próprio xterm, não a seleção nativa do browser. */
:deep(.xterm),
:deep(.xterm *),
:deep(.xterm-rows),
:deep(.xterm-screen),
:deep(.xterm-screen canvas) {
  user-select: none !important;
  -webkit-user-select: none !important;
}

/* Cursor I-beam dentro do terminal, igual ao PuTTY/MobaXterm */
:deep(.xterm-viewport),
:deep(.xterm-screen) {
  cursor: text !important;
}

/* Mantém o helper textarea focável, mas fora da área visível para evitar caret/seleção nativos. */
:deep(.xterm-helper-textarea) {
  position: absolute !important;
  left: -9999px !important;
  top: 0 !important;
  width: 1px !important;
  height: 1px !important;
  opacity: 0 !important;
  pointer-events: none !important;
  z-index: -1 !important;
  caret-color: transparent !important;
}

/* Garante que o overlay de seleção não bloqueie eventos de mouse */
:deep(.xterm-selection),
:deep(.xterm-selection div) {
  user-select: none !important;
  -webkit-user-select: none !important;
  pointer-events: none !important;
}
</style>
