import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash, webcrypto } from 'node:crypto'
vi.mock('./api', () => ({ default: {} }))
import { SftpUploadQueue, type UploadState, type UploadTransport } from './sftp-upload-queue'
const stored = new Map<string, string>()
beforeEach(() => {
  stored.clear(); vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value), removeItem: (key: string) => stored.delete(key) })
})
function file(name: string, size: number, byte = 1): File { return Object.assign(new Blob([new Uint8Array(size).fill(byte)]), { name, lastModified: 1 }) as File }
function fixture() {
  const rows = new Map<string, UploadState>(), chunks = new Map<string, Array<{ index: number; offset: number; size: number; hash: string }>>()
  const published = vi.fn(), changed = vi.fn(), hooks: { chunk?: () => Promise<void>; create?: () => Promise<void>; action?: (action: string) => Promise<void>; fail?: boolean; conflictName?: string } = {}
  const set = (row: UploadState, state: string) => { row.state = state; row.revision++; row.actions = { send: state === 'created', resume: state === 'paused', publish: ['ready', 'conflict'].includes(state), cancel: !['completed', 'failed', 'cancelled'].includes(state), cleanup: ['completed', 'failed', 'cancelled'].includes(state), inspect: false }; return structuredClone(row) }
  const transport: UploadTransport = {
    create: vi.fn<UploadTransport['create']>(async item => {
      await hooks.create?.()
      const old = rows.get(item.key); if (old) return structuredClone(old)
      const row: UploadState = { transferId: item.key, revision: 0, state: 'created', expectedBytes: item.size, confirmedBytes: 0, errorCode: null, requestedPath: '/home/' + item.name, finalPath: null, cleanupStatus: 'none', sameSession: true, actions: { send: true, resume: false, publish: false, cancel: true, cleanup: false, inspect: false } }
      rows.set(item.key, row); return structuredClone(row)
    }),
    get: vi.fn<UploadTransport['get']>(item => Promise.resolve(structuredClone(rows.get(item.key)!))),
    action: vi.fn<UploadTransport['action']>(async (item, action, _signal, extra: { conflictPolicy?: string } = {}) => {
      await hooks.action?.(action)
      const row = rows.get(item.key)!
      if (action === 'cleanup') { row.cleanupStatus = 'removed'; row.actions.cleanup = false; return structuredClone(row) }
      row.cleanupStatus = 'pending'
      return set(row, action === 'prepare' ? 'paused' : action === 'finish' ? 'ready' : action === 'cancel' ? 'cancelled' : item.name === hooks.conflictName && extra.conflictPolicy !== 'keep-both' ? 'conflict' : 'completed')
    }),
    chunks: vi.fn<UploadTransport['chunks']>(item => Promise.resolve(structuredClone(chunks.get(item.key) ?? []))),
    chunk: vi.fn<UploadTransport['chunk']>(async (item, index, offset, hash, bytes) => {
      await hooks.chunk?.()
      if (hooks.fail) throw new Error('lost acknowledgement')
      const row = rows.get(item.key)!
      expect(createHash('sha256').update(Buffer.from(bytes)).digest('hex')).toBe(hash)
      chunks.set(item.key, [...(chunks.get(item.key) ?? []), { index, offset, size: bytes.byteLength, hash }])
      row.confirmedBytes += bytes.byteLength; return set(row, 'paused')
    }),
  }
  const queue = new SftpUploadQueue(changed, published, 'queue', transport)
  return { queue, transport, published, hooks, rows, chunks }
}
const settled = async (queue: SftpUploadQueue) => vi.waitFor(() => expect(queue.items.some(item => ['running', 'queued'].includes(item.state))).toBe(false))
describe('bounded upload queue', () => {
  it('rejects an oversized batch atomically without reading any file', () => {
    const { queue, transport } = fixture(), files = Array.from({ length: 9 }, (_, i) => file(String(i), 1))
    expect(() => queue.enqueue(files, 7, '/home')).toThrow('8 arquivos')
    expect(queue.items).toHaveLength(0); expect(transport.create).not.toHaveBeenCalled()
    expect(() => queue.enqueue([file('large', 32 * 1024 * 1024 + 1)], 7, '/home')).toThrow('32 MiB')
  })
  it('sends sequential bounded chunks and publishes once, including an empty file', async () => {
    const { queue, transport, published } = fixture()
    queue.enqueue([file('a', 1024 * 1024 + 1), file('empty', 0)], 7, '/home'); await settled(queue)
    expect(queue.items.map(item => item.state)).toEqual(['done', 'done'])
    expect(transport.chunk).toHaveBeenCalledTimes(2); expect(published).toHaveBeenCalledTimes(2)
    expect(queue.items.every(item => item.operation?.cleanupStatus === 'removed')).toBe(true)
  })
  it('keeps conflict isolated and requires explicit keep-both', async () => {
    const s = fixture(); s.hooks.conflictName = 'a'
    s.queue.enqueue([file('a', 1), file('b', 1)], 7, '/home'); await settled(s.queue)
    expect(s.queue.items.map(item => item.state)).toEqual(['conflict', 'done'])
    await s.queue.publish(s.queue.items[0], undefined, true)
    expect(s.queue.items[0].state).toBe('done')
  })
  it('pauses after a confirmed chunk and verifies all prefix hashes on resume', async () => {
    const s = fixture(); s.hooks.chunk = () => { s.queue.pause(s.queue.items[0]); return Promise.resolve() }
    s.queue.enqueue([file('a', 1024 * 1024 + 1)], 7, '/home'); await settled(s.queue)
    expect(s.queue.items[0]).toMatchObject({ state: 'paused', operation: { confirmedBytes: 1024 * 1024 } })
    delete s.hooks.chunk
    await s.queue.resume(s.queue.items[0], file('different-name', 1024 * 1024 + 1, 2))
    expect(s.queue.items[0].error).toContain('difere do prefixo'); expect(s.transport.chunk).toHaveBeenCalledTimes(1)
  })
  it('does not retry a chunk or publication after an uncertain response', async () => {
    const s = fixture(); s.hooks.fail = true
    s.queue.enqueue([file('a', 1)], 7, '/home'); await settled(s.queue)
    expect(s.queue.items[0].state).toBe('unknown'); expect(s.transport.chunk).toHaveBeenCalledTimes(1)
    expect(s.published).not.toHaveBeenCalled()
  })
  it('cancels at a confirmed boundary and never publishes the cancelled item', async () => {
    const s = fixture(); s.hooks.chunk = async () => { await s.queue.cancel(s.queue.items[0]) }
    s.queue.enqueue([file('a', 1024 * 1024 + 1)], 7, '/home'); await settled(s.queue)
    expect(s.queue.items[0].state).toBe('cancelled'); expect(s.transport.chunk).toHaveBeenCalledTimes(1); expect(s.published).not.toHaveBeenCalled()
  })
  it('honors cancellation received during final verification', async () => {
    const s = fixture(); s.hooks.action = async action => { if (action === 'finish') await s.queue.cancel(s.queue.items[0]) }
    s.queue.enqueue([file('a', 1)], 7, '/home'); await settled(s.queue)
    expect(s.queue.items[0].state).toBe('cancelled'); expect(s.published).not.toHaveBeenCalled()
  })
  it.each(['pause', 'cancel'] as const)('does not start a new chunk after %s during local reading', async intent => {
    const s = fixture(), value = file('a', 1)
    vi.spyOn(value, 'slice').mockImplementation(() => ({ arrayBuffer: async () => {
      if (intent === 'pause') s.queue.pause(s.queue.items[0]); else await s.queue.cancel(s.queue.items[0])
      return new Uint8Array([1]).buffer
    } }) as Blob)
    s.queue.enqueue([value], 7, '/home'); await settled(s.queue)
    expect(s.transport.chunk).not.toHaveBeenCalled(); expect(s.published).not.toHaveBeenCalled()
    expect(s.queue.items[0].state).toBe(intent === 'pause' ? 'paused' : 'cancelled')
  })
  it('drops a late old-context response without continuing or publishing', async () => {
    const s = fixture(); let release!: () => void
    s.hooks.create = () => new Promise<void>(resolve => { release = resolve })
    s.queue.enqueue([file('a', 1)], 7, '/home'); await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    s.queue.dispose(true); release(); await new Promise(resolve => setTimeout(resolve, 0))
    expect(s.transport.action).not.toHaveBeenCalled(); expect(s.published).not.toHaveBeenCalled(); expect(stored.has('queue')).toBe(false)
  })
  it('restores metadata only and requires file reselection after reload', async () => {
    const s = fixture(); s.hooks.chunk = () => { s.queue.pause(s.queue.items[0]); return Promise.resolve() }
    s.queue.enqueue([file('a', 1024 * 1024 + 1)], 7, '/home'); await settled(s.queue); s.queue.dispose(false)
    const restored = new SftpUploadQueue(vi.fn(), vi.fn(), 'queue', s.transport)
    expect(restored.items[0]).toMatchObject({ state: 'reselect' }); expect(restored.items[0].file).toBeUndefined()
    await expect(restored.resume(restored.items[0])).rejects.toThrow('Selecione novamente')
  })
})

describe('reconciliation after a conflicting upload', () => {
  async function conflict() {
    const context = fixture()
    context.hooks.conflictName = 'data.txt'
    context.queue.enqueue([file('data.txt', 16)], 7, '/home')
    await settled(context.queue)
    const item = context.queue.items[0]
    expect(item.state).toBe('conflict')
    return { ...context, item, row: context.rows.get(item.key)! }
  }

  it('does not retry or discard a conflict until cancellation and cleanup are confirmed', async () => {
    const { queue, item, hooks, published, row } = await conflict()
    const original = item.key
    queue.remove(item)
    expect(queue.items).toContain(item)
    await expect(queue.retry(item)).rejects.toThrow('limpeza')
    await queue.cancel(item)
    expect(row.state).toBe('cancelled')
    expect(item.operation?.cleanupStatus).toBe('removed')
    delete hooks.conflictName
    await queue.retry(item)
    expect(item.key).not.toBe(original)
    expect(item.state).toBe('done')
    expect(published).toHaveBeenCalledOnce()
    queue.remove(item)
    expect(queue.items).toHaveLength(0)
  })

  it('preserves uncertainty on failed refresh, cancel and publish without duplicating delivery', async () => {
    const { queue, item, transport, published } = await conflict()
    vi.mocked(transport.get).mockRejectedValueOnce(new Error('offline'))
    await queue.refresh(item)
    expect(item.error).toContain('consultar')
    vi.mocked(transport.get).mockRejectedValueOnce(new Error('offline'))
    await queue.cancel(item)
    expect(item.state).toBe('unknown')
    expect(item.error).toContain('cancelamento')
    await queue.refresh(item)
    expect(item.state).toBe('conflict')
    vi.mocked(transport.action).mockRejectedValueOnce(new Error('offline'))
    await queue.publish(item, 'new-name')
    expect(item.state).toBe('unknown')
    expect(item.error).toContain('sem confirmação')
    expect(published).not.toHaveBeenCalled()
  })

  it('keeps pending cleanup visible and rejects reselection of a different size', async () => {
    const { queue, item, hooks, row } = await conflict()
    hooks.action = action => action === 'cleanup' ? Promise.reject(new Error('offline')) : Promise.resolve()
    await queue.cancel(item)
    expect(item.error).toContain('limpeza')
    queue.remove(item)
    expect(queue.items).toContain(item)
    await expect(queue.retry(item)).rejects.toThrow('limpeza')
    await expect(queue.resume(item, file('data.txt', 15))).rejects.toThrow('tamanho')
    row.sameSession = false
    await queue.refresh(item)
    expect(item.state).toBe('unknown')
    expect(item.operation?.sameSession).toBe(false)
  })

  it.each(['expired', 'failed', 'ready', 'paused', 'created', 'publishing'])('refreshes %s without starting another upload', async state => {
    const { queue, item, row, transport } = await conflict()
    row.state = state
    row.actions.publish = false
    await queue.publish(item)
    expect(item.state).toBe(['failed', 'expired'].includes(state) ? 'error' : state === 'publishing' ? 'unknown' : 'paused')
    expect(transport.create).toHaveBeenCalledOnce()
  })
})
