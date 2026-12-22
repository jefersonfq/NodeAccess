/** NA-0226 — connected devices: profile (own), admin report/policy and platform summary. */
import api from './api'
import type { LoginSession } from './login-sessions.service'

export interface DeviceSession extends LoginSession { deviceId: number | null }
export interface ConnectedDevice {
  id: number; label: string | null; browser: string | null; os: string | null
  firstSeenAt: string; lastSeenAt: string; firstIp: string | null; lastIp: string | null
  lastAuthMethod: string | null; loginCount: number; current: boolean
}
export interface MyDevices {
  currentDeviceId: number | null
  devices: Array<ConnectedDevice & { sessions: DeviceSession[] }>
  otherSessions: DeviceSession[]
}
export interface DeviceReportRow {
  deviceId: number; userId: number; userName: string; userEmail: string
  browser: string | null; os: string | null; label: string | null
  firstSeenAt: string; lastSeenAt: string; lastIp: string | null; lastAuthMethod: string | null; loginCount: number
  isNew: boolean; activeSessions: number; extensions: number
}
export interface DeviceReport {
  summary: { usersWithDevices: number; activeDevices: number; newDevices: number; usersWithManyDevices: number }
  rows: DeviceReportRow[]
  total: number
}
export interface DeviceReportQuery { periodDays?: number; search?: string; authMethod?: string; onlyNew?: boolean; page?: number; limit?: number }
export interface DevicePolicy { retentionDays: number; newDeviceAlertEnabled: boolean }
export interface PlatformDeviceSummary {
  periodDays: number
  tenants: Array<{ tenantId: number; tenantName: string; usersWithDevices: number; activeDevices: number; newDevices: number; usersWithManyDevices: number }>
  newPerDay: Array<{ day: string; total: number }>
}

/** "Browser · System", or the name the user gave the device. */
export function deviceLabel(device: Pick<ConnectedDevice, 'label' | 'browser' | 'os'>, unknown = '—'): string {
  return device.label || [device.browser, device.os].filter(Boolean).join(' · ') || unknown
}

const clean = (query: DeviceReportQuery): Record<string, string | number | boolean> =>
  Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined && value !== '' && value !== false))

export const connectedDevicesService = {
  mine: async (): Promise<MyDevices> => (await api.get<MyDevices>('/auth/me/devices')).data,
  alerts: async (): Promise<ConnectedDevice[]> => (await api.get<{ alerts: ConnectedDevice[] }>('/auth/me/device-alerts')).data.alerts,
  revokeSession: (ref: string): Promise<unknown> => api.delete(`/auth/me/login-sessions/${encodeURIComponent(ref)}`),
  revokeOthers: async (): Promise<number> => (await api.post<{ revoked: number }>('/auth/me/login-sessions/revoke-others', {})).data.revoked,
  rename: (id: number, label: string | null): Promise<unknown> => api.patch(`/auth/me/devices/${id}`, { label }),
  acknowledge: (id: number): Promise<unknown> => api.post(`/auth/me/devices/${id}/acknowledge`, {}),
  forget: async (id: number): Promise<number> => (await api.post<{ revoked: number }>(`/auth/me/devices/${id}/forget`, {})).data.revoked,

  report: async (query: DeviceReportQuery): Promise<DeviceReport> => (await api.get<DeviceReport>('/reports/devices', { params: clean(query) })).data,
  adminDisconnect: async (id: number): Promise<number> => (await api.post<{ revoked: number }>(`/reports/devices/${id}/disconnect`, {})).data.revoked,
  adminForget: async (id: number): Promise<number> => (await api.post<{ revoked: number }>(`/reports/devices/${id}/forget`, {})).data.revoked,

  policy: async (): Promise<DevicePolicy> => (await api.get<DevicePolicy>('/device-policy')).data,
  savePolicy: async (policy: DevicePolicy): Promise<DevicePolicy> => (await api.put<DevicePolicy>('/device-policy', policy)).data,

  platformSummary: async (periodDays: number): Promise<PlatformDeviceSummary> =>
    (await api.get<PlatformDeviceSummary>('/platform/devices/summary', { params: { periodDays } })).data,
}

/** CSV of the report rows (no hashes or tokens are ever part of a row). Values are quoted; formulas are neutralised. */
export function deviceReportCsv(rows: DeviceReportRow[], headers: string[], yesNo: [string, string]): string {
  const cell = (value: string | number | null | undefined): string => {
    let text = value === null || value === undefined ? '' : String(value)
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return `"${text.replace(/"/g, '""')}"`
  }
  const lines = rows.map(row => [
    row.userName, row.userEmail, deviceLabel(row, ''), row.browser, row.os, row.lastIp, row.lastAuthMethod,
    row.firstSeenAt, row.lastSeenAt, row.loginCount, row.activeSessions, row.extensions, row.isNew ? yesNo[0] : yesNo[1],
  ].map(cell).join(','))
  return [headers.map(cell).join(','), ...lines].join('\r\n')
}
