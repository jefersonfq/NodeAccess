import { createHash } from 'node:crypto'
import { posix } from 'node:path'
import type { SftpTransfer } from '@prisma/client'
import { AppError } from '../../shared/errors.js'
import type { SftpPrincipal } from './sftp-agent-wire.js'

export const TRANSFER_MAX_BYTES = 32 * 1024 * 1024
export const TRANSFER_CHUNK_BYTES = 1024 * 1024
export const TRANSFER_LIMITS = Object.freeze({ actorOperations: 8, tenantOperations: 32,
  actorBytes: 256 * 1024 * 1024, tenantBytes: 1024 * 1024 * 1024, actorActive: 1, tenantActive: 4 })
export type TransferState = 'created' | 'receiving' | 'paused' | 'verifying' | 'ready' | 'conflict' | 'publishing' | 'completed' | 'cancelled' | 'failed' | 'unknown' | 'expired'
const next: Record<TransferState, readonly TransferState[]> = {
  created: ['receiving', 'cancelled', 'failed', 'expired'],
  receiving: ['paused', 'verifying', 'cancelled', 'failed', 'unknown'],
  paused: ['receiving', 'verifying', 'cancelled', 'failed', 'expired', 'unknown'],
  verifying: ['ready', 'cancelled', 'failed', 'unknown'],
  ready: ['publishing', 'cancelled', 'failed', 'expired', 'unknown'],
  conflict: ['publishing', 'cancelled', 'failed', 'expired', 'unknown'],
  publishing: ['completed', 'conflict', 'cancelled', 'failed', 'unknown'],
  completed: [], cancelled: [], failed: [], unknown: [], expired: [],
}
export function transferError(code: string, status = 409): AppError {
  const messages: Record<string, string> = {
    SFTP_OPERATION_IN_PROGRESS: 'A operação está em andamento ou mudou. Atualize o estado antes de continuar.',
    SFTP_CAPACITY_EXCEEDED: 'Limite de transferências ou espaço temporário atingido. Resolva as operações pendentes.',
    SFTP_SESSION_CHANGED: 'Esta transferência pertence a outra sessão autenticada e não pode ser retomada automaticamente.',
    SFTP_TRANSFER_EXPIRED: 'O prazo para continuar esta transferência terminou.',
    SFTP_CONTENT_MISMATCH: 'O conteúdo recebido não corresponde ao tamanho ou à integridade esperada.',
    SFTP_RESULT_UNKNOWN: 'O resultado remoto não pôde ser confirmado. Não repita a publicação automaticamente.',
    SFTP_DESTINATION_EXISTS: 'O destino já existe. Escolha outro nome ou mantenha ambos.',
    SFTP_CAPABILITY_UNSUPPORTED: 'O servidor ou diretório não oferece as garantias exigidas para publicar com segurança.',
    SFTP_IDEMPOTENCY_CONFLICT: 'Esta chave já foi usada para outra transferência.',
    SFTP_INVALID_TRANSFER: 'Nome, diretório ou tamanho de transferência inválido.',
  }
  return new AppError(messages[code] ?? 'Não foi possível concluir a transferência com segurança.', status, code)
}
export function assertTransferTransition(from: string, to: string): void {
  if (!Object.hasOwn(next, from) || !Object.hasOwn(next, to) || (from !== to && !next[from as TransferState].includes(to as TransferState))) {
    throw transferError('SFTP_OPERATION_IN_PROGRESS')
  }
}
export function transferRouteKey(route: unknown): string {
  if (!route || typeof route !== 'object' || Array.isArray(route)) throw transferError('SFTP_INVALID_TRANSFER', 422)
  const value = route as Record<string, unknown>
  if (!['direct', 'bastion', 'user_agent', 'tenant_agent', 'private_access_connector'].includes(String(value.type))
    || typeof value.hostFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.hostFingerprint)
    || Object.keys(value).some(key => !['type', 'hostFingerprint', 'agentId', 'generation', 'owner'].includes(key))) throw transferError('SFTP_INVALID_TRANSFER', 422)
  const agent = value.type !== 'direct' && value.type !== 'bastion'
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
  if (agent && (!Number.isSafeInteger(value.agentId) || Number(value.agentId) <= 0 || typeof value.generation !== 'string'
    || !uuid.test(value.generation) || typeof value.owner !== 'string' || !uuid.test(value.owner))) throw transferError('SFTP_INVALID_TRANSFER', 422)
  if (!agent && (value.agentId !== undefined || value.generation !== undefined || value.owner !== undefined)) throw transferError('SFTP_INVALID_TRANSFER', 422)
  return transferDigest(JSON.stringify([value.type, value.hostFingerprint, value.agentId ?? null, value.generation ?? null, value.owner ?? null]))
}
export function transferDigest(value: string | Buffer): string { return createHash('sha256').update(value).digest('hex') }
export function transferAuthBinding(principal: SftpPrincipal): string {
  return transferDigest(JSON.stringify([principal.sub, principal.tenantId, principal.sid ?? null,
    principal.sessionVersion ?? 0, principal.platformTenantId ?? null, principal.actingTenantId ?? null, principal.impersonatedByUserId ?? null]))
}
function containsPathControlCharacter(value: string): boolean {
  return value.includes('\0') || value.includes('\r') || value.includes('\n')
}
export function validateTransferName(name: string): void {
  if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\') || containsPathControlCharacter(name)
    || Buffer.byteLength(name) > 255) throw transferError('SFTP_INVALID_TRANSFER', 422)
}
export function validateTransferInput(directory: string, name: string, size: number): void {
  validateTransferName(name)
  if (!directory.startsWith('/') || containsPathControlCharacter(directory) || Buffer.byteLength(directory) > 4096
    || posix.normalize(directory) !== directory || !Number.isSafeInteger(size) || size < 0 || size > TRANSFER_MAX_BYTES) {
    throw transferError('SFTP_INVALID_TRANSFER', 422)
  }
}
export interface TransferProjection {
  schemaVersion: number; transferId: string; revision: number; state: string; hostId: number; requestedPath: string; finalPath: string | null
  expectedBytes: number; confirmedBytes: number; hash: string | null; publicationStatus: string; integrityStatus: string
  cleanupStatus: string; cancelRequested: boolean; errorCode: string | null; createdAt: string; updatedAt: string; expiresAt: string
  actions: { send: boolean; resume: boolean; publish: boolean; cancel: boolean; cleanup: boolean; inspect: boolean }
}
export function transferProjection(row: SftpTransfer): TransferProjection {
  const continuable = row.expiresAt.getTime() > Date.now()
  const publication = row.state === 'completed' ? 'confirmed' : row.state === 'publishing' || row.state === 'unknown' ? 'unknown' : 'not_confirmed'
  return {
    schemaVersion: 2, transferId: row.id, revision: row.revision, state: row.state,
    hostId: row.hostId, requestedPath: posix.join(row.directory, row.requestedName), finalPath: row.finalPath,
    expectedBytes: row.size, confirmedBytes: row.confirmedBytes, hash: row.contentHash,
    publicationStatus: publication, integrityStatus: row.contentHash ? 'verified' : 'not_verified',
    cleanupStatus: row.cleanup, cancelRequested: row.cancelRequested, errorCode: row.errorCode,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), expiresAt: row.expiresAt.toISOString(),
    actions: { send: row.state === 'created' && !row.cancelRequested && continuable,
      resume: row.state === 'paused' && row.writerState === 'closed' && !row.slotHeld && !row.cancelRequested && continuable,
      publish: ['ready', 'conflict'].includes(row.state) && !row.cancelRequested && continuable,
      cancel: !['completed', 'cancelled', 'failed', 'expired', 'unknown'].includes(row.state),
      cleanup: ['pending'].includes(row.cleanup) && row.writerState === 'closed' && !row.slotHeld && row.state !== 'unknown',
      inspect: row.state === 'unknown' || (['receiving', 'verifying', 'publishing'].includes(row.state) && Date.now() - row.updatedAt.getTime() >= 7 * 60_000) },
  }
}
