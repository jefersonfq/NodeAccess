import api from './api'
import type { AxiosResponse } from 'axios'
export interface RadiusConfigPublic {
  labUdpAllowed: boolean
  transport?: 'udp' | 'tls'; secondary?: { address: string; port: number; serverName?: string } | null; tls?: { serverName: string; hasCaCert: boolean; hasClientCert: boolean; hasClientKey: boolean } | null; configurationState?: 'missing' | 'valid' | 'corrupt' | 'recovery'; canRecover?: boolean
  enabled: boolean; source: 'database' | 'file' | 'none'; readOnly: boolean
  address: string | null; port: number; timeoutMs: number; hasSecret: boolean
  recoveryReady: boolean; localLoginEnabled: boolean; ssoRequired: boolean; updatedAt: string | null
}
export interface RadiusConfigInput { transport?: 'udp' | 'tls'; secondary?: { address: string; port: number; serverName?: string } | null; tls?: {serverName: string; caCert?: string; clientCert?: string; clientKey?: string}; enabled: boolean; address: string; port: number; timeoutMs: number; secret?: string }
export interface RadiusTestResult { status: 'accepted' | 'rejected' | 'unavailable'; checkedAt: string }
export interface RadiusHistoryEntry { timestamp: string; source: 'login' | 'test'; status: 'accepted' | 'rejected' | 'unavailable'; transport: 'udp' | 'tls'; endpoint: 'primary' | 'secondary'; latencyMs: number; category: string | null }
export const radiusIntegrationService = {
  history: (): Promise<AxiosResponse<{entries: RadiusHistoryEntry[]}>> => api.get('/integrations/radius/history'),
  recover: (input: {password: string; token: string}): Promise<AxiosResponse<RadiusConfigPublic>> => api.post('/integrations/radius/recover', input),
  get: (): Promise<AxiosResponse<RadiusConfigPublic>> => api.get<RadiusConfigPublic>('/integrations/radius'),
  save: (input: RadiusConfigInput): Promise<AxiosResponse<RadiusConfigPublic>> => api.put<RadiusConfigPublic>('/integrations/radius', input),
  test: (input: { username: string; password: string }): Promise<AxiosResponse<RadiusTestResult>> => api.post<RadiusTestResult>('/integrations/radius/test-authentication', input),
}
