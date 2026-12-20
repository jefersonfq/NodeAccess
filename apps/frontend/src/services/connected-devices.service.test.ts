import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }))
vi.mock('./api', () => ({ default: api }))
import { connectedDevicesService, deviceLabel, deviceReportCsv, type DeviceReportRow } from './connected-devices.service'

beforeEach(() => {
  vi.clearAllMocks()
  api.get.mockResolvedValue({ data: { alerts: [], rows: [], total: 0 } })
  api.post.mockResolvedValue({ data: { revoked: 2 } })
  api.put.mockImplementation((_url: string, body: unknown) => Promise.resolve({ data: body }))
})

describe('NA-0226 connected devices service', () => {
  it('calls the own-device endpoints, encoding the session reference', async () => {
    await connectedDevicesService.mine()
    expect(api.get).toHaveBeenCalledWith('/auth/me/devices')
    await connectedDevicesService.revokeSession('a/b')
    expect(api.delete).toHaveBeenCalledWith('/auth/me/login-sessions/a%2Fb')
    expect(await connectedDevicesService.revokeOthers()).toBe(2)
    await connectedDevicesService.rename(6, null)
    expect(api.patch).toHaveBeenCalledWith('/auth/me/devices/6', { label: null })
    expect(await connectedDevicesService.forget(6)).toBe(2)
    expect(api.post).toHaveBeenCalledWith('/auth/me/devices/6/forget', {})
  })
  it('sends only the filters that are set to the admin report', async () => {
    await connectedDevicesService.report({ periodDays: 30, search: '', authMethod: undefined, onlyNew: false, page: 1, limit: 30 })
    expect(api.get).toHaveBeenCalledWith('/reports/devices', { params: { periodDays: 30, page: 1, limit: 30 } })
    await connectedDevicesService.report({ onlyNew: true, search: 'ana' })
    expect(api.get).toHaveBeenLastCalledWith('/reports/devices', { params: { onlyNew: true, search: 'ana' } })
    expect(await connectedDevicesService.savePolicy({ retentionDays: 30, newDeviceAlertEnabled: false })).toEqual({ retentionDays: 30, newDeviceAlertEnabled: false })
    await connectedDevicesService.platformSummary(15)
    expect(api.get).toHaveBeenLastCalledWith('/platform/devices/summary', { params: { periodDays: 15 } })
  })
  it('names devices by label, then browser and system', () => {
    expect(deviceLabel({ label: 'Casa', browser: 'Chrome', os: 'Linux' })).toBe('Casa')
    expect(deviceLabel({ label: null, browser: 'Chrome', os: 'Linux' })).toBe('Chrome · Linux')
    expect(deviceLabel({ label: null, browser: null, os: null }, 'Desconhecido')).toBe('Desconhecido')
  })
  it('builds a quoted CSV that neutralises spreadsheet formulas', () => {
    const row: DeviceReportRow = { deviceId: 1, userId: 2, userName: '=HYPERLINK("x")', userEmail: 'ana@example.test', browser: 'Chrome', os: 'Linux', label: 'Casa "1"',
      firstSeenAt: '2026-12-01T00:00:00Z', lastSeenAt: '2026-12-20T00:00:00Z', lastIp: '203.0.113.1', lastAuthMethod: 'local', loginCount: 3, isNew: true, activeSessions: 1, extensions: 0 }
    const csv = deviceReportCsv([row], ['Usuário', 'E-mail'], ['sim', 'não'])
    const [header, line] = csv.split('\r\n')
    expect(header).toBe('"Usuário","E-mail"')
    expect(line).toContain('"\'=HYPERLINK(""x"")"')
    expect(line).toContain('"Casa ""1"""')
    expect(line?.endsWith('"sim"')).toBe(true)
  })
})
