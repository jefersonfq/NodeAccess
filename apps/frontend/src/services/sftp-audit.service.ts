import api from './api'
import type { SftpAuditProjection, SftpAuditResult } from '@nodeaccess/shared'
import type { AxiosResponse } from 'axios'
import type { UploadState } from './sftp-upload-queue'
export interface SftpAuditRow {
  id: string
  source: 'transfer' | 'legacy'
  actorId: number
  actorNameCurrent: string | null
  hostId: number
  hostNameCurrent: string | null
  timestamp: string
  family: SftpAuditProjection['family']
  result: SftpAuditResult
  action: string | null
  path: string | null
  detailsAllowed: boolean
  fields?: SftpAuditProjection['fields']
}
export interface SftpAuditFilters { hostId?: number; actorId?: number; source?: string; from?: string; to?: string; cursor?: string }
export const sftpAuditService = {
  async currentTransfer(hostId: number, transferId: string, signal: AbortSignal): Promise<UploadState> {
    const base = `/sftp/${hostId}/transfers/${transferId}`
    const { data } = await api.get<UploadState>(base, { signal })
    if (signal.aborted || !data.actions.cleanup) return data
    return (await api.post<UploadState>(`${base}/cleanup`, { revision: data.revision }, { signal, timeout: 330_000 })).data
  },
  list: (params: SftpAuditFilters, signal: AbortSignal): Promise<AxiosResponse<{ data: SftpAuditRow[]; nextCursor: string | null; upper: string }>> => api.get('/sftp/audit', { params, signal }),
  detail: (row: SftpAuditRow, signal: AbortSignal): Promise<AxiosResponse<SftpAuditRow>> => api.get(`/sftp/audit/${row.source}/${row.id}`, { signal }),
}
export const sftpAuditResultLabels: Record<SftpAuditResult, string> = {
  not_recorded: 'Resultado não registrado', invalid: 'Dados inconsistentes', started: 'Iniciado', in_progress: 'Em andamento', ready: 'Pronto para publicar',
  paused: 'Pausado', conflict: 'Conflito de nome', success_recorded: 'Sucesso registrado', failure_recorded: 'Falha registrada', remote_read: 'Leitura remota concluída',
  published: 'Publicação confirmada', unknown: 'Resultado desconhecido', cancelled: 'Cancelado', expired: 'Expirado',
}
