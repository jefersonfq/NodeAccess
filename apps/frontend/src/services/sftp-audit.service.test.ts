import { beforeEach, describe, expect, it, vi } from 'vitest'
const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('./api', () => ({ default: http }))
import { sftpAuditResultLabels, sftpAuditService } from './sftp-audit.service'

const id = '5e40f152-e909-4c70-b345-9c05542498d6'
const operation = { transferId: id, revision: 4, state: 'completed', cleanupStatus: 'pending', actions: { cleanup: true } }
beforeEach(() => vi.resetAllMocks())
describe('audit current-operation action', () => {
  it('uses only the freshly authorized cleanup action and current revision', async () => {
    const signal = new AbortController().signal
    const cleaned = { ...operation, revision: 6, cleanupStatus: 'removed', actions: { cleanup: false } }
    http.get.mockResolvedValue({ data: operation })
    http.post.mockResolvedValue({ data: cleaned })
    expect(await sftpAuditService.currentTransfer(7, id, signal)).toEqual(cleaned)
    expect(http.post).toHaveBeenCalledWith(`/sftp/7/transfers/${id}/cleanup`, { revision: 4 }, { signal, timeout: 330_000 })
  })
  it('does not mutate an uncertain or unauthorized operation', async () => {
    const observed = { ...operation, state: 'unknown', actions: { cleanup: false } }
    http.get.mockResolvedValue({ data: observed })
    expect(await sftpAuditService.currentTransfer(7, id, new AbortController().signal)).toEqual(observed)
    expect(http.post).not.toHaveBeenCalled()
  })
  it('does not clean after context cancellation during the state read', async () => {
    const controller = new AbortController()
    http.get.mockImplementation(() => { controller.abort(); return Promise.resolve({ data: operation }) })
    await sftpAuditService.currentTransfer(7, id, controller.signal)
    expect(http.post).not.toHaveBeenCalled()
    expect(sftpAuditResultLabels.paused).toBe('Pausado')
  })
})
