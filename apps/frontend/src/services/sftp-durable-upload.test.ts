import { beforeEach, describe, expect, it, vi } from 'vitest'
import { webcrypto } from 'node:crypto'
const http = vi.hoisted(() => ({ post: vi.fn(), put: vi.fn(), get: vi.fn() }))
vi.mock('./api', () => ({ default: http }))
import { publishRelayTarget } from './sftp-durable-upload'
const base = { transferId: '5e40f152-e909-4c70-b345-9c05542498d6', revision: 1, state: 'created', finalPath: null, cleanupStatus: 'none', actions: { publish: false, cancel: true, cleanup: false } }
beforeEach(() => { vi.resetAllMocks(); vi.stubGlobal('crypto', webcrypto) })
describe('durable target of bounded browser relay', () => {
  it.each(['cleanup', 'recovery'])('does not update a new context after delayed %s', async phase => {
    let active = true
    const progress = vi.fn()
    http.post.mockResolvedValueOnce({ data: base })
    http.put.mockResolvedValue({ data: { ...base, state: 'ready', actions: { publish: true, cancel: true } } })
    if (phase === 'cleanup') {
      http.post.mockResolvedValueOnce({ data: { ...base, state: 'completed', finalPath: '/dest/a', actions: { cleanup: true } } })
        .mockImplementationOnce(() => { active = false; return Promise.reject(new Error('aborted')) })
    } else {
      http.post.mockRejectedValueOnce(new Error('lost response'))
      http.get.mockImplementationOnce(() => { active = false; return Promise.resolve({ data: { ...base, state: 'completed', finalPath: '/dest/a' } }) })
    }
    await expect(publishRelayTarget(7, '/dest', 'a', new Blob(['x']), () => active, progress)).rejects.toThrow()
    expect(progress).not.toHaveBeenCalled()
  })
  it('sends privately, publishes once and reports cleanup separately', async () => {
    http.post.mockResolvedValueOnce({ data: base }).mockResolvedValueOnce({ data: { ...base, state: 'completed', finalPath: '/dest/a', cleanupStatus: 'pending', actions: { cleanup: true } } }).mockRejectedValueOnce(new Error('cleanup unavailable'))
    http.put.mockResolvedValue({ data: { ...base, state: 'ready', actions: { publish: true } } })
    expect(await publishRelayTarget(7, '/dest', 'a', new Blob(['x']), () => true, vi.fn())).toEqual({ path: '/dest/a', cleanupPending: true })
    expect(http.put.mock.calls[0][0]).toContain('/content')
    expect(http.put.mock.calls[0][1]).toBeInstanceOf(FormData)
    expect(http.put.mock.calls[0][2]).toMatchObject({ headers: { 'Content-Type': 'multipart/form-data' } })
    expect(http.post.mock.calls.filter(call => String(call[0]).endsWith('/publish'))).toHaveLength(1)
  })
  it('observes a lost publication response without publishing a second time', async () => {
    http.post.mockResolvedValueOnce({ data: base }).mockRejectedValueOnce(new Error('lost HTTP response'))
    http.put.mockResolvedValue({ data: { ...base, state: 'ready', actions: { publish: true, cancel: true } } })
    http.get.mockResolvedValue({ data: { ...base, state: 'completed', finalPath: '/dest/a', cleanupStatus: 'pending', actions: {} } })
    expect(await publishRelayTarget(7, '/dest', 'a', new Blob(['x']), () => true, vi.fn())).toMatchObject({ path: '/dest/a' })
    expect(http.post.mock.calls.filter(call => String(call[0]).endsWith('/publish'))).toHaveLength(1)
  })
  it('does not publish an unverified or unknown target', async () => {
    http.post.mockResolvedValue({ data: base })
    http.put.mockResolvedValue({ data: { ...base, state: 'unknown', errorCode: 'SFTP_RESULT_UNKNOWN', actions: {} } })
    http.get.mockResolvedValue({ data: { ...base, state: 'unknown', actions: {} } })
    await expect(publishRelayTarget(7, '/dest', 'a', new Blob(['x']), () => true, vi.fn())).rejects.toThrow('SFTP_RESULT_UNKNOWN')
    expect(http.post).toHaveBeenCalledTimes(1)
  })
})
