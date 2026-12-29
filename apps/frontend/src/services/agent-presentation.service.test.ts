import { describe, expect, it } from 'vitest'
import { agentDiagnosticCatalog } from '@nodeaccess/shared'
import en from '@/locales/en.json'
import ptBR from '@/locales/pt-BR.json'
import { agentAttentionReason, agentOperationalState, agentPurpose } from './agent-presentation.service'

const translate = (messages: object) => (key: string, values: Record<string, unknown> = {}): string =>
  String(key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], messages)).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]))
const t = translate(ptBR)

describe('agent presentation', () => {
  it('uses product language for every supported agent purpose', () => {
    expect(agentPurpose({ agentType: 'PROXY_AGENT', agentMode: 'USER_BOUND' }, t).label).toBe('Agente pessoal')
    expect(agentPurpose({ agentType: 'PROXY_AGENT', agentMode: 'SERVICE_BOUND' }, t).label).toBe('Agente compartilhado')
    expect(agentPurpose({ agentType: 'PRIVATE_ACCESS_CONNECTOR', agentMode: 'SERVICE_BOUND' }, t).label).toBe('Conector de rede privada')
  })

  it('prioritizes revoked/offline and identifies degraded health', () => {
    expect(agentOperationalState({ online: true, revokedAt: '2026-01-01', tlsMode: 'verified', heartbeatAgeMs: 0, versionStatus: 'current' })).toBe('revoked')
    expect(agentOperationalState({ online: false, revokedAt: null, tlsMode: 'insecure', heartbeatAgeMs: 0, versionStatus: 'current' })).toBe('offline')
    expect(agentOperationalState({ online: true, revokedAt: null, tlsMode: 'insecure', heartbeatAgeMs: 0, versionStatus: 'current' })).toBe('attention')
    expect(agentOperationalState({ online: true, revokedAt: null, tlsMode: 'verified', heartbeatAgeMs: 61_000, versionStatus: 'current' })).toBe('attention')
    expect(agentOperationalState({ online: true, revokedAt: null, tlsMode: 'verified', heartbeatAgeMs: 0, versionStatus: 'outdated' })).toBe('attention')
    expect(agentAttentionReason({ tlsMode: 'insecure', heartbeatAgeMs: 0, versionStatus: 'current', minimumSupportedVersion: '1.0.0' }, t)).toContain('TLS')
  })

  it('shows maintenance as an actionable attention state', () => {
    expect(agentOperationalState({ online: true, revokedAt: null, tlsMode: 'verified', heartbeatAgeMs: 0, versionStatus: 'current', maintenanceMode: true })).toBe('attention')
    expect(agentAttentionReason({ tlsMode: 'verified', heartbeatAgeMs: 0, versionStatus: 'current', minimumSupportedVersion: '1.0.0', maintenanceMode: true }, t)).toContain('manutenção')
  })
})

import { agentConnectionDiagnostic, agentHistoryDiagnostic } from './agent-presentation.service'
it('does not present an old failure as current after recovery', () => {
  const agent = { online: true, revokedAt: null, lastOfflineReason: 'HEARTBEAT_TIMEOUT', lastDisconnectReason: 'AUTH_REVOKED', lastOfflineAt: '2026-09-28T12:00:00Z', lastDisconnectedAt: '2026-09-28T11:00:00Z' }
  expect(agentConnectionDiagnostic(agent, t)).toBeNull()
  expect(agentConnectionDiagnostic({ ...agent, online: false }, t)?.code).toBe('HEARTBEAT_TIMEOUT')
  expect(agentConnectionDiagnostic({ ...agent, online: false, lastOfflineAt: '2026-09-28T10:00:00Z' }, t)?.code).toBe('AUTH_REVOKED')
  expect(agentConnectionDiagnostic({ ...agent, online: false, lastOfflineReason: null, lastDisconnectReason: null }, t)?.message).toContain('Nenhuma conexão')
})
it('shows reported time separately, safe reference and handles malformed history', () => {
  const diagnostic = agentHistoryDiagnostic({ action: 'agent_diagnostic_reported', details: JSON.stringify({ code: 'DNS_FAILED', source: 'agent', reportedAt: '2026-09-28T12:00:00Z', attemptId: 'test' }) }, t)
  expect(diagnostic.label).toContain('DNS')
  expect(diagnostic).toMatchObject({ reference: 'test', reportedAt: '2026-09-28T12:00:00Z' })
  expect(agentHistoryDiagnostic({ action: 'agent_disconnected', details: '{invalid' }, t).label).toBe('agent_disconnected')
})
it('keeps every diagnosis equal to the shared catalog in Portuguese and translated in English', () => {
  for (const [code, { message, action }] of Object.entries(agentDiagnosticCatalog)) {
    const key = code as keyof typeof ptBR.agentDiagnostics
    expect(ptBR.agentDiagnostics[key]).toEqual({ message, action })
    expect(en.agentDiagnostics[key].message).not.toBe(message)
  }
})
it('explains agents in the language of the person', () => {
  const english = translate(en)
  expect(agentPurpose({ agentType: 'PROXY_AGENT', agentMode: 'USER_BOUND' }, english).label).toBe('Personal agent')
  const agent = { tlsMode: 'verified' as const, heartbeatAgeMs: 0, versionStatus: 'outdated' as const, minimumSupportedVersion: '2.0.0' }
  expect(agentAttentionReason(agent, english)).toBe('Outdated version: update to 2.0.0 or later.')
  expect(agentAttentionReason({ ...agent, minimumSupportedVersion: undefined }, english)).toBe('Outdated version: update to the current version.')
  expect(agentAttentionReason({ ...agent, versionStatus: 'current', heartbeatAgeMs: 61_000 }, english)).toContain('Late heartbeat')
  expect(agentHistoryDiagnostic({ action: 'agent_diagnostic_reported', details: '{"code":"FUTURE_CODE"}' }, english).label).toContain('interrupted')
  expect(agentHistoryDiagnostic({ action: 'agent_connected' }, english).label).toBe('Agent connected.')
})
