import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRenderer, nextTick, reactive, ssrContextKey, type Component } from 'vue'
import SftpAuditView from './SftpAuditView.vue'

const api = vi.hoisted(() => ({
  list: vi.fn(), detail: vi.fn(), currentTransfer: vi.fn(), downloadBackup: vi.fn(),
  saveBlobAs: vi.fn(), restoreBackup: vi.fn(), backupDiff: vi.fn(),
}))
const dialog = vi.hoisted(() => ({ warning: vi.fn<(options: { onPositiveClick: () => Promise<void> }) => void>(), destroyAll: vi.fn() }))
const message = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const auth = reactive({ user: { id: 3, tenantId: 4 }, isAuthenticated: true })
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, locale: { value: 'en' } }) }))
vi.mock('naive-ui', () => ({ useDialog: () => dialog, useMessage: () => message }))
vi.mock('@/services/sftp-audit.service', () => ({ sftpAuditService: api, sftpAuditResultLabels: {} }))
vi.mock('@/services/sftp.service', () => ({ sftpService: api, getSftpErrorMessage: (e: Error) => Promise.resolve(e.message) }))

const row = { hostId: 2, actorId: 3, detailsAllowed: true, fields: {
  transferId: 'tx', action: 'writeFile', success: true, path: '/files/report', backupPath: '/files/previous.bak',
} }
interface AuditState {
  hostId: string; actorId: string; from: string; to: string; source: string
  rows: unknown[]; error: string; detail: unknown; detailError: string; currentOperation: string
  diffData: unknown; diffError: string; busy: boolean
  load(reset?: boolean): Promise<void>; clear(): void; next(): void; previous(): void
  openDetail(item: object): Promise<void>; inspectCurrentTransfer(): Promise<void>
  confirmRestore(): void; downloadBackup(): Promise<void>; viewDiff(): Promise<void>
}

// Keep Vue lifecycle and watchers active without mounting the browser-only modal library.
const renderer = createRenderer<object, object>({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  setText() {}, setElementText() {}, parentNode: () => null, nextSibling: () => null,
  insert() {}, remove() {}, patchProp() {},
})
let state: AuditState
let unmount: () => void
beforeEach(async () => {
  vi.resetAllMocks()
  auth.isAuthenticated = true
  api.list.mockResolvedValue({ data: { data: [row], nextCursor: 'page-2' } })
  api.detail.mockResolvedValue({ data: row })
  const app = renderer.createApp({ ...SftpAuditView, render: () => null } as Component)
  app.provide(ssrContextKey, {})
  const vm = app.mount({})
  state = (vm.$ as unknown as { setupState: AuditState }).setupState
  unmount = () => app.unmount()
  await nextTick()
})
afterEach(() => unmount())

it('validates IDs before sending filters and resets the cursor on clear', async () => {
  state.hostId = '-1'
  await state.load()
  expect(state.error).toContain('inteiro positivo')
  expect(api.list).toHaveBeenCalledOnce()
  Object.assign(state, { hostId: '2', actorId: '3', source: 'legacy', from: '2026-01-01', to: '2026-01-02' })
  await state.load(true)
  state.next()
  expect(api.list.mock.lastCall?.[0]).toEqual({ hostId: 2, actorId: 3, source: 'legacy', cursor: 'page-2',
    from: '2026-01-01T00:00:00.000Z', to: '2026-01-02T00:00:00.000Z' })
  state.previous()
  expect(api.list.mock.lastCall?.[0]).not.toHaveProperty('cursor')
  state.clear()
  expect(api.list.mock.lastCall?.[0]).toEqual({})
})

it('discards late list and detail responses on logout and invalidates outstanding confirmation', async () => {
  await state.openDetail(row)
  state.confirmRestore()
  const confirm = dialog.warning.mock.calls[0][0].onPositiveClick
  const pending = Promise.withResolvers<{ data: typeof row }>()
  api.detail.mockReturnValueOnce(pending.promise)
  const detail = state.openDetail(row)
  const list = state.load()
  auth.isAuthenticated = false
  await nextTick()
  pending.resolve({ data: row })
  await Promise.all([list, detail, confirm()])
  expect(state.detail).toBeNull()
  expect(state.rows).toEqual([])
  expect(api.restoreBackup).not.toHaveBeenCalled()
  expect(dialog.destroyAll).toHaveBeenCalled()
})

it('does not allow backup actions without permission', async () => {
  const redacted = { ...row, detailsAllowed: false }
  api.detail.mockResolvedValueOnce({ data: redacted })
  await state.openDetail(redacted)
  await state.downloadBackup()
  await state.viewDiff()
  state.confirmRestore()
  expect(api.downloadBackup).not.toHaveBeenCalled()
  expect(api.backupDiff).not.toHaveBeenCalled()
  expect(dialog.warning).not.toHaveBeenCalled()
})

it('requires confirmation, saves the backup by basename and refreshes only after success', async () => {
  await state.openDetail(row)
  const data = new Blob(['fixture'])
  api.downloadBackup.mockResolvedValue({ data })
  await state.downloadBackup()
  expect(api.saveBlobAs).toHaveBeenCalledWith(data, 'previous.bak')
  state.confirmRestore()
  expect(api.restoreBackup).not.toHaveBeenCalled()
  await dialog.warning.mock.calls[0][0].onPositiveClick()
  expect(api.restoreBackup).toHaveBeenCalledWith(2, '/files/report', '/files/previous.bak')
  expect(message.success).toHaveBeenCalledOnce()
  expect(api.list).toHaveBeenCalledTimes(2)
})

it('inspects the current transfer independently from historical details and releases busy state on errors', async () => {
  await state.openDetail(row)
  api.currentTransfer.mockResolvedValueOnce({ state: 'completed', cleanupStatus: 'removed' })
  await state.inspectCurrentTransfer()
  expect(state.currentOperation).toContain('completed')
  const failure = new Error('offline')
  for (const fn of [api.currentTransfer, api.downloadBackup, api.backupDiff, api.restoreBackup, api.detail]) fn.mockRejectedValueOnce(failure)
  await state.inspectCurrentTransfer()
  expect(state.currentOperation).toBe('offline')
  await state.viewDiff()
  expect(state.diffError).toBe('offline')
  await state.downloadBackup()
  state.confirmRestore()
  await dialog.warning.mock.calls[0][0].onPositiveClick()
  expect(message.error).toHaveBeenCalledTimes(2)
  expect(state.busy).toBe(false)
  await state.openDetail(row)
  expect(state.detailError).toBe('offline')
})
