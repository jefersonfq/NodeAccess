import api from './api'
import { SFTP_TRANSFER_MAX_BYTES } from '@nodeaccess/shared'

export interface UploadState {
  transferId: string; revision: number; state: string; expectedBytes: number; confirmedBytes: number; errorCode: string | null
  requestedPath: string; finalPath: string | null; cleanupStatus: string; sameSession: boolean
  actions: { send: boolean; resume: boolean; publish: boolean; cancel: boolean; cleanup: boolean; inspect: boolean }
}
interface Chunk { index: number; offset: number; size: number; hash: string }
export interface UploadItem {
  key: string; hostId: number; directory: string; name: string; size: number; file?: File; operation?: UploadState
  state: 'queued' | 'running' | 'paused' | 'conflict' | 'done' | 'cancelled' | 'error' | 'unknown' | 'reselect'
  error: string; pause: boolean; cancel: boolean
}
const CHUNK_BYTES = 1024 * 1024
class ReselectFileError extends Error {}
async function digest(bytes: ArrayBuffer): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('')
}
export interface UploadTransport {
  create: (item: UploadItem, signal: AbortSignal) => Promise<UploadState>
  get: (item: UploadItem, signal: AbortSignal) => Promise<UploadState>
  action: (item: UploadItem, action: string, signal: AbortSignal, extra?: { name?: string; conflictPolicy?: string }) => Promise<UploadState>
  chunks: (item: UploadItem, signal: AbortSignal) => Promise<Chunk[]>
  chunk: (item: UploadItem, index: number, offset: number, hash: string, bytes: ArrayBuffer, signal: AbortSignal) => Promise<UploadState>
}
export const uploadApi: UploadTransport = {
  create: async (item: UploadItem, signal: AbortSignal) => (await api.post<UploadState>(`/sftp/${item.hostId}/transfers`, { directory: item.directory, name: item.name, size: item.size }, { headers: { 'idempotency-key': item.key }, signal })).data,
  get: async (item: UploadItem, signal: AbortSignal) => (await api.get<UploadState>(`/sftp/${item.hostId}/transfers/${item.operation!.transferId}`, { signal })).data,
  action: async (item: UploadItem, action: string, signal: AbortSignal, extra = {}) => (await api.post<UploadState>(`/sftp/${item.hostId}/transfers/${item.operation!.transferId}/${action}`, { revision: item.operation!.revision, ...extra }, { signal, timeout: 330_000 })).data,
  chunks: async (item: UploadItem, signal: AbortSignal) => (await api.get<{ chunks: Chunk[] }>(`/sftp/${item.hostId}/transfers/${item.operation!.transferId}/chunks`, { signal })).data.chunks,
  chunk: async (item: UploadItem, index: number, offset: number, hash: string, bytes: ArrayBuffer, signal: AbortSignal) => (await api.put<UploadState>(`/sftp/${item.hostId}/transfers/${item.operation!.transferId}/chunks/${index}`, bytes,
    { params: { revision: item.operation!.revision, offset, hash }, headers: { 'Content-Type': 'application/octet-stream' }, signal, timeout: 330_000 })).data,
}

function recoveryItem(input: unknown): UploadItem | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const value = input as Record<string, unknown>
  if (typeof value.key !== 'string' || !Number.isSafeInteger(value.hostId) || Number(value.hostId) < 1 || typeof value.directory !== 'string'
    || typeof value.name !== 'string' || typeof value.size !== 'number' || !Number.isSafeInteger(value.size) || value.size < 0 || value.size > SFTP_TRANSFER_MAX_BYTES) return undefined
  const item: UploadItem = { key: value.key, hostId: Number(value.hostId), directory: value.directory, name: value.name, size: value.size, state: 'reselect', error: '', pause: true, cancel: false }
  const operation = value.operation as Record<string, unknown> | undefined
  if (operation && typeof operation.transferId === 'string' && /^[a-f0-9-]{36}$/.test(operation.transferId)) {
    item.operation = { transferId: operation.transferId, revision: 0, state: 'unknown', expectedBytes: item.size, confirmedBytes: 0, errorCode: null,
      requestedPath: '', finalPath: null, cleanupStatus: 'unknown', sameSession: false,
      actions: { send: false, resume: false, publish: false, cancel: false, cleanup: false, inspect: false } }
  }
  return item
}

/** File references only; one item/chunk in flight. Unknown results are never automatically retried. */
export class SftpUploadQueue {
  readonly items: UploadItem[] = []
  private running = false
  private disposed = false
  private readonly controller = new AbortController()
  constructor(private readonly changed: () => void, private readonly published: (item: UploadItem) => void,
    private readonly storageKey: string, private readonly transport = uploadApi) {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
      if (Array.isArray(saved)) for (const value of (saved as unknown[]).slice(0, 8)) { const item = recoveryItem(value); if (item) this.items.push(item) }
    } catch { /* Unusable local recovery metadata does not authorize remote access. */ }
  }
  private notify(): void {
    if (this.disposed) return
    try { sessionStorage.setItem(this.storageKey, JSON.stringify(this.items.map(({ key, hostId, directory, name, size, operation }) => ({ key, hostId, directory, name, size, operation })))) } catch { /* Queue remains usable if browser storage is unavailable. */ }
    this.changed()
  }
  enqueue(files: File[], hostId: number, directory: string): void {
    if (this.disposed) return
    if (files.length + this.items.length > 8) throw new Error('A fila comporta até 8 arquivos. Remova itens concluídos antes de adicionar outros.')
    if (files.some(file => file.size > SFTP_TRANSFER_MAX_BYTES)) throw new Error('O limite por arquivo é 32 MiB.')
    for (const file of files) this.items.push({ key: crypto.randomUUID(), hostId, directory, name: file.name, size: file.size, file, state: 'queued', error: '', pause: false, cancel: false })
    this.notify(); void this.drain()
  }
  pause(item: UploadItem): void { item.pause = true; if (item.state === 'queued') item.state = 'paused'; this.notify() }
  async cancel(item: UploadItem): Promise<void> {
    item.cancel = true
    if (item.state === 'running') { this.notify(); return }
    try {
      if (item.operation) {
        item.operation = await this.transport.get(item, this.controller.signal)
        if (item.operation.actions.cancel) item.operation = await this.transport.action(item, 'cancel', this.controller.signal)
        this.setRemoteState(item)
        await this.cleanup(item)
      } else item.state = 'cancelled'
    } catch { item.state = 'unknown'; item.error = 'Não foi possível confirmar o cancelamento. Consulte o estado antes de repetir.' }
    this.notify()
  }
  async resume(item: UploadItem, file?: File): Promise<void> {
    if (this.disposed || item.state === 'running') return
    if (file) { if (file.size !== item.size) throw new Error('O tamanho não corresponde ao arquivo original.'); item.file = file }
    if (!item.file) throw new Error('Selecione novamente o arquivo para verificar seu conteúdo antes de retomar.')
    item.pause = false; item.cancel = false; item.error = ''; item.state = 'queued'; this.notify(); await this.drain()
  }
  async refresh(item: UploadItem): Promise<void> {
    if (!item.operation || this.disposed) return
    try { item.operation = await this.transport.get(item, this.controller.signal); this.setRemoteState(item); await this.cleanup(item) }
    catch { item.error = 'Não foi possível consultar esta operação.' }
    this.notify()
  }
  async retry(item: UploadItem): Promise<void> {
    if (item.operation) {
      await this.refresh(item)
      if (!['failed', 'cancelled', 'expired'].includes(item.operation.state) || !['none', 'removed'].includes(item.operation.cleanupStatus)) throw new Error('Resolva o resultado e a limpeza da operação anterior antes de repetir.')
      delete item.operation; item.key = crypto.randomUUID()
    }
    await this.resume(item)
  }
  async publish(item: UploadItem, name?: string, keepBoth = false): Promise<void> {
    if (!item.operation || this.running || this.disposed) return
    this.running = true; item.state = 'running'; this.notify()
    try {
      item.operation = await this.transport.get(item, this.controller.signal)
      if (!item.operation.actions.publish) { this.setRemoteState(item); return }
      item.operation = await this.transport.action(item, 'publish', this.controller.signal, { ...(name ? { name } : {}), conflictPolicy: keepBoth ? 'keep-both' : 'fail' })
      this.setRemoteState(item); if (!this.disposed && item.operation.state === 'completed') this.published(item)
      await this.cleanup(item)
    } catch { item.state = 'unknown'; item.error = 'Publicação sem confirmação. Consulte o estado; não publique outra cópia.' }
    finally { this.running = false; this.notify(); void this.drain() }
  }
  remove(item: UploadItem): void {
    if (!['done', 'cancelled', 'error'].includes(item.state) || (item.operation && item.operation.cleanupStatus !== 'removed' && item.operation.cleanupStatus !== 'none')) return
    const index = this.items.indexOf(item); if (index >= 0) this.items.splice(index, 1); this.notify()
  }
  dispose(clear: boolean): void { this.disposed = true; this.controller.abort(); if (clear) sessionStorage.removeItem(this.storageKey) }
  private setRemoteState(item: UploadItem): void {
    const row = item.operation!
    item.state = row.state === 'completed' ? 'done' : row.state === 'cancelled' ? 'cancelled' : row.state === 'conflict' ? 'conflict'
      : row.state === 'paused' || row.state === 'ready' || row.state === 'created' ? 'paused' : row.state === 'failed' || row.state === 'expired' ? 'error' : 'unknown'
    item.error = row.errorCode ?? ''
    if (!row.sameSession) { item.state = 'unknown'; item.error = 'Esta operação pertence a outra sessão autenticada.' }
  }
  private async cleanup(item: UploadItem): Promise<void> {
    if (!item.operation?.actions.cleanup) return
    try { item.operation = await this.transport.action(item, 'cleanup', this.controller.signal) }
    catch { item.error = 'Resultado preservado; limpeza do temporário ainda não confirmada.' }
  }
  private async verifiedPrefix(item: UploadItem): Promise<Chunk[]> {
    const chunks = await this.transport.chunks(item, this.controller.signal)
    let offset = 0
    for (const [index, chunk] of chunks.entries()) {
      if (chunk.index !== index || chunk.offset !== offset || chunk.size !== Math.min(CHUNK_BYTES, item.size - offset)) throw new Error('Prefixo registrado inconsistente.')
      const bytes = await item.file!.slice(offset, offset + chunk.size).arrayBuffer()
      if (this.disposed || await digest(bytes) !== chunk.hash) throw new ReselectFileError('O arquivo selecionado difere do prefixo confirmado. Selecione o arquivo correto para retomar.')
      offset += chunk.size
    }
    if (offset !== item.operation!.confirmedBytes) throw new Error('Prefixo registrado inconsistente.')
    return chunks
  }
  private async send(item: UploadItem): Promise<void> {
    const signal = this.controller.signal
    item.operation = item.operation ? await this.transport.get(item, signal) : await this.transport.create(item, signal)
    if (this.disposed) return
    this.notify()
    if (!item.operation.sameSession) throw new Error('Esta operação pertence a outra sessão autenticada.')
    if (item.cancel) { item.operation = await this.transport.action(item, 'cancel', signal); this.setRemoteState(item); await this.cleanup(item); return }
    if (item.operation.state === 'created') item.operation = await this.transport.action(item, 'prepare', signal)
    if (this.disposed) return
    if (item.operation.state === 'paused') {
      const chunks = await this.verifiedPrefix(item)
      for (let index = chunks.length; !this.disposed && item.operation.confirmedBytes < item.size && !item.pause && !item.cancel; index++) {
        const offset = item.operation.confirmedBytes, bytes = await item.file!.slice(offset, offset + CHUNK_BYTES).arrayBuffer()
        const hash = await digest(bytes)
        if (this.disposed) return
        if (item.pause || item.cancel) break
        item.operation = await this.transport.chunk(item, index, offset, hash, bytes, signal); this.notify()
        if (item.operation.state !== 'paused') break
      }
      if (this.disposed) return
      if (item.cancel && item.operation.actions.cancel) item.operation = await this.transport.action(item, 'cancel', signal)
      else if (!item.pause && item.operation.state === 'paused' && item.operation.confirmedBytes === item.size) item.operation = await this.transport.action(item, 'finish', signal)
    }
    if (this.disposed) return
    if (item.cancel && item.operation.actions.cancel) item.operation = await this.transport.action(item, 'cancel', signal)
    if (!item.pause && !item.cancel && item.operation.actions.publish) item.operation = await this.transport.action(item, 'publish', signal, { conflictPolicy: 'fail' })
    this.setRemoteState(item); if (!this.disposed && item.state === 'done') this.published(item)
    await this.cleanup(item)
  }
  private async drain(): Promise<void> {
    if (this.running || this.disposed) return
    this.running = true
    try {
      for (;;) {
        const item = this.items.find(value => value.state === 'queued')
        if (!item || this.disposed) break
        item.state = 'running'; this.notify()
        try { await this.send(item) }
        catch (error) {
          if (error instanceof ReselectFileError) { delete item.file; item.state = 'reselect' }
          else item.state = item.operation ? 'unknown' : 'error'
          item.error = error instanceof Error ? error.message : 'Envio sem confirmação. Consulte o estado.'
        }
        this.notify()
      }
    } finally { this.running = false }
  }
}
