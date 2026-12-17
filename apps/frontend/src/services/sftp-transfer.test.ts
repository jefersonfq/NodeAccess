import { beforeEach, describe, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ list: vi.fn(), download: vi.fn(), upload: vi.fn() }))
vi.mock('./sftp.service', () => ({ sftpService: mocks }))
vi.mock('./sftp-durable-upload', () => ({ publishRelayTarget: mocks.upload }))
import { checkTransfer, targetFilePath, transferRemoteFile, type RemoteFile } from './sftp-transfer'
import { SFTP_TRANSFER_MAX_BYTES } from '@nodeaccess/shared'

const source: RemoteFile = { hostId: 1, sessionId: 9, path: '/a/ação.bin', name: 'ação.bin', size: 4, scope: '1:2' }
const destination = { hostId: 2, directory: '/destino' }
beforeEach(() => {
  vi.resetAllMocks()
  mocks.list.mockResolvedValue({ data: { entries: [] } })
  mocks.download.mockResolvedValue({ data: new Blob([new Uint8Array([0, 255, 1, 128])]) })
  mocks.upload.mockResolvedValue({ path: '/destino/ação.bin', cleanupPending: false })
})
describe('browser SFTP relay', () => {
  it('preserves binary bytes and uses bounded read and durable publication', async () => {
    const phase = vi.fn()
    expect(await transferRemoteFile(source, destination, () => true, phase, vi.fn())).toBe('/destino/ação.bin')
    expect(mocks.download.mock.calls[0][3]).toEqual({ sessionId: 9, bounded: true })
    const uploaded = mocks.upload.mock.calls[0][3] as Blob
    expect(mocks.upload.mock.calls[0].slice(0, 3)).toEqual([2, '/destino', 'ação.bin'])
    expect([...new Uint8Array(await uploaded.arrayBuffer())]).toEqual([0, 255, 1, 128])
    expect(phase.mock.calls).toEqual([['download'], ['upload']])
  })
  it('copies an empty file', async () => {
    mocks.download.mockResolvedValue({ data: new Blob([]) })
    await transferRemoteFile({ ...source, size: 0 }, destination, () => true, vi.fn(), vi.fn())
    expect((mocks.upload.mock.calls[0][3] as Blob).size).toBe(0)
  })
  it('blocks conflicts, same path and oversized source before downloading', async () => {
    await expect(checkTransfer(source, { hostId: 1, directory: '/a' })).rejects.toThrow('SFTP_TRANSFER_SAME')
    await expect(checkTransfer({ ...source, size: SFTP_TRANSFER_MAX_BYTES + 1 }, destination)).rejects.toThrow('SFTP_TRANSFER_SIZE')
    mocks.list.mockResolvedValue({ data: { entries: [{ name: source.name, type: 'directory' }] } })
    await expect(transferRemoteFile(source, destination, () => true, vi.fn(), vi.fn())).rejects.toThrow('SFTP_TRANSFER_EXISTS')
    expect(mocks.download).not.toHaveBeenCalled()
    expect(mocks.upload).not.toHaveBeenCalled()
  })
  it('does not send after access context changes during download', async () => {
    const active = vi.fn().mockReturnValueOnce(true).mockReturnValue(false)
    await expect(transferRemoteFile(source, destination, active, vi.fn(), vi.fn())).rejects.toThrow('SFTP_TRANSFER_CONTEXT')
    expect(mocks.upload).not.toHaveBeenCalled()
  })
  it('does not download after access context changes during preflight', async () => {
    await expect(transferRemoteFile(source, destination, () => false, vi.fn(), vi.fn())).rejects.toThrow('SFTP_TRANSFER_CONTEXT')
    expect(mocks.download).not.toHaveBeenCalled()
  })
  it('rejects an oversized response even if metadata was smaller', async () => {
    mocks.download.mockResolvedValue({ data: { size: SFTP_TRANSFER_MAX_BYTES + 1 } })
    await expect(transferRemoteFile(source, destination, () => true, vi.fn(), vi.fn())).rejects.toThrow('SFTP_TRANSFER_SIZE')
    expect(mocks.upload).not.toHaveBeenCalled()
  })
  it.each(['list', 'download', 'upload'] as const)('propagates %s failure without retrying writes', async operation => {
    mocks[operation].mockRejectedValue(new Error('access denied'))
    await expect(transferRemoteFile(source, destination, () => true, vi.fn(), vi.fn())).rejects.toThrow('access denied')
    expect(mocks.upload.mock.calls.length).toBe(operation === 'upload' ? 1 : 0)
  })
  it.each([['relative', 'a'], ['/', '../a'], ['/', '..'], ['/', ''], ['/bad\n', 'a'], ['/', 'a' + String.fromCharCode(0)], ['/' + String.fromCharCode(0), 'a']])('rejects invalid destination %s / %s', (directory, name) => {
    expect(() => targetFilePath(directory, name)).toThrow('SFTP_TRANSFER_PATH')
  })
  it('joins the filesystem root correctly', () => expect(targetFilePath('/', 'a')).toBe('/a'))
})
