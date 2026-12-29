import { agentDiagnosticCatalog, agentDisconnectCode, type AgentDiagnosticCode } from '@nodeaccess/shared'
import type { AgentInfo, AgentMode, AgentType } from './agent.service'

export type AgentOperationalState = 'online' | 'attention' | 'offline' | 'revoked'

/** `t` of the caller: these texts follow the language chosen by the person. */
type Translate = (key: string, values?: Record<string, unknown>) => string

const purposeKeys: Record<`${AgentType}:${AgentMode}`, string> = {
  'PROXY_AGENT:USER_BOUND': 'personal',
  'PROXY_AGENT:SERVICE_BOUND': 'shared',
  'PRIVATE_ACCESS_CONNECTOR:SERVICE_BOUND': 'connector',
  'PRIVATE_ACCESS_CONNECTOR:USER_BOUND': 'connectorPersonal',
}

export function agentPurpose(agent: Pick<AgentInfo, 'agentType' | 'agentMode'>, t: Translate): { label: string; description: string } {
  const key = `agents.purposes.${purposeKeys[`${agent.agentType}:${agent.agentMode}`]}`
  return { label: t(`${key}.label`), description: t(`${key}.description`) }
}

function diagnosticText(code: AgentDiagnosticCode, t: Translate): { message: string; action: string } {
  return { message: t(`agentDiagnostics.${code}.message`), action: t(`agentDiagnostics.${code}.action`) }
}

export function agentOperationalState(agent: Pick<AgentInfo, 'online' | 'revokedAt' | 'tlsMode' | 'heartbeatAgeMs' | 'versionStatus' | 'maintenanceMode'>): AgentOperationalState {
  if (agent.revokedAt) return 'revoked'
  if (!agent.online) return 'offline'
  if (agent.maintenanceMode) return 'attention'
  if (agent.tlsMode === 'insecure' || agent.versionStatus === 'outdated' || (agent.heartbeatAgeMs !== null && agent.heartbeatAgeMs !== undefined && agent.heartbeatAgeMs > 60_000)) return 'attention'
  return 'online'
}

export function agentAttentionReason(agent: Pick<AgentInfo, 'tlsMode' | 'heartbeatAgeMs' | 'versionStatus' | 'minimumSupportedVersion' | 'maintenanceMode'>, t: Translate): string | null {
  if (agent.maintenanceMode) return t('agents.attentionReasons.maintenance')
  if (agent.tlsMode === 'insecure') return t('agents.attentionReasons.tls')
  if (agent.versionStatus === 'outdated') return agent.minimumSupportedVersion ? t('agents.attentionReasons.version', { version: agent.minimumSupportedVersion }) : t('agents.attentionReasons.versionCurrent')
  if (agent.heartbeatAgeMs !== null && agent.heartbeatAgeMs !== undefined && agent.heartbeatAgeMs > 60_000) return t('agents.attentionReasons.heartbeat')
  return null
}

export function agentConnectionDiagnostic(agent: Pick<AgentInfo, 'online' | 'revokedAt' | 'lastOfflineReason' | 'lastDisconnectReason' | 'lastOfflineAt' | 'lastDisconnectedAt'>, t: Translate): { code: AgentDiagnosticCode | null; message: string; action: string } | null {
  if (agent.online && !agent.revokedAt) return null
  const reason = agent.revokedAt ? 'AUTH_REVOKED' :
    (agent.lastOfflineReason && (!agent.lastDisconnectedAt || Date.parse(agent.lastOfflineAt ?? '') >= Date.parse(agent.lastDisconnectedAt))
      ? agent.lastOfflineReason : agent.lastDisconnectReason ?? agent.lastOfflineReason)
  if (!reason) return { code: null, message: t('agents.neverConnected.message'), action: t('agents.neverConnected.action') }
  const code = agentDisconnectCode(reason)
  return { code, ...diagnosticText(code, t) }
}

function knownCode(code: string): AgentDiagnosticCode {
  return Object.hasOwn(agentDiagnosticCatalog, code) ? code as AgentDiagnosticCode : 'CONNECTION_LOST'
}

export function agentHistoryDiagnostic(event: { action: string; details?: string | null }, t: Translate): { label: string; reference: string | null; reportedAt: string | null; } {
  try {
    const parsed: unknown = JSON.parse(event.details ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { label: event.action, reference: null, reportedAt: null }
    const details = parsed as Record<string, unknown>
    const code = typeof details.code === 'string' ? knownCode(details.code) : typeof details.reason === 'string' ? agentDisconnectCode(details.reason) : null
    return { label: code ? diagnosticText(code, t).message : event.action === 'agent_connected' ? t('agents.connectedEvent') : event.action,
      reference: typeof details.attemptId === 'string' ? details.attemptId : typeof details.connectionId === 'string' ? details.connectionId : null,
      reportedAt: details.source === 'agent' && typeof details.reportedAt === 'string' ? details.reportedAt : null }
  } catch { return { label: event.action, reference: null, reportedAt: null } }
}
