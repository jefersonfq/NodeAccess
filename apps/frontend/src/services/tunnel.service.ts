import type { AxiosResponse } from 'axios'
import api from './api'

export interface TunnelInfo {
  localAgent?: { id: number; name: string; port: number }
  id:         string
  hostId:     number
  hostName:   string
  connectionMethod: 'direct' | 'bastion' | 'user_agent' | 'tenant_agent' | 'private_access_connector'
  bindAddress: '127.0.0.1' | '0.0.0.0'
  localPort:  number
  requestedLocalPort: number
  assignedLocalPort: number
  usedPortFallback: boolean
  remoteHost: string
  remotePort: number
  createdAt:  string
  description?: string
  portForwardingId?: number
}

export interface CreateTunnelDto {
  portForwardingId?: number
  hostId:     number
  bindAddress?: '127.0.0.1' | '0.0.0.0'
  localPort:  number
  remoteHost: string
  remotePort: number
  description?: string
}

export interface TestTunnelTargetDto {
  hostId:     number
  remoteHost: string
  remotePort: number
}

export interface TunnelTargetTestResult {
  success: boolean
  message: string
  latencyMs: number | null
  connectionMethod: 'direct' | 'bastion' | 'user_agent' | 'tenant_agent' | 'private_access_connector'
}

export const tunnelService = {
  list(): Promise<AxiosResponse<TunnelInfo[]>> {
    return api.get<TunnelInfo[]>('/tunnels')
  },

  create(dto: CreateTunnelDto): Promise<AxiosResponse<TunnelInfo>> {
    return api.post<TunnelInfo>('/tunnels', dto).then(result => {
      window.dispatchEvent(new Event('nodeaccess:tunnels-changed'))
      return result
    })
  },

  testTarget(dto: TestTunnelTargetDto): Promise<AxiosResponse<TunnelTargetTestResult>> {
    return api.post<TunnelTargetTestResult>('/tunnels/test', dto)
  },

  publishLocal(id: string, agentId: number, port: number): Promise<AxiosResponse<TunnelInfo>> {
    return api.post<TunnelInfo>(`/tunnels/${id}/local-agent`, { agentId, port })
  },
  unpublishLocal(id: string): Promise<AxiosResponse<TunnelInfo>> {
    return api.delete<TunnelInfo>(`/tunnels/${id}/local-agent`)
  },
  close(id: string): Promise<AxiosResponse<void>> {
    return api.delete(`/tunnels/${id}`).then(result => {
      window.dispatchEvent(new Event('nodeaccess:tunnels-changed'))
      return result
    })
  },
}
