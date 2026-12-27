import api from './api'
import { cacheTtls } from './cache-ttl.service'
import { createTimedPromiseCache } from './service-cache'

// A refused or interrupted change also clears the cached list: it may be gone, or have been applied without an answer.

export interface PortForwarding {
  id:          number
  hostId:      number
  description: string | null
  bindAddress: '127.0.0.1' | '0.0.0.0'
  webEnabled:  boolean
  webProtocol: 'http' | 'https'
  localPort:   number
  remoteHost:  string
  remotePort:  number
  autoStart:   boolean
  createdAt:   string
}

export interface PortForwardingWithHost extends PortForwarding {
  hostName: string
  hostIp:   string
  hostConnectionMode: 'DIRECT' | 'AGENT' | 'AGENT_USER' | 'AGENT_TENANT_FALLBACK' | 'PRIVATE_ACCESS_CONNECTOR' | 'AUTO'
}

export interface CreatePortForwardingDto {
  description?: string
  bindAddress?: '127.0.0.1' | '0.0.0.0'
  webEnabled?:  boolean
  webProtocol?: 'http' | 'https'
  localPort:    number
  remoteHost:   string
  remotePort:   number
  autoStart?:   boolean
}

const forwardingsListCache = createTimedPromiseCache<{ data: PortForwardingWithHost[] }>(cacheTtls.forwardingsList, { name: 'forwardings:list-all' })

export const portForwardingService = {
  listAll: (): Promise<{ data: PortForwardingWithHost[] }> =>
    forwardingsListCache.get(() => api.get<PortForwardingWithHost[]>('/forwardings')),

  list:   (hostId: number): ReturnType<typeof api.get<PortForwarding[]>> =>
    api.get<PortForwarding[]>(`/forwardings/${hostId}`),

  create: (hostId: number, data: CreatePortForwardingDto): ReturnType<typeof api.post<PortForwarding>> =>
    api.post<PortForwarding>(`/forwardings/${hostId}`, data).finally(() => {
      forwardingsListCache.clear('forwarding:create')
    }),

  update: (hostId: number, id: number, data: Partial<Omit<PortForwarding, 'id' | 'hostId' | 'createdAt'>>): ReturnType<typeof api.patch<PortForwarding>> =>
    api.patch<PortForwarding>(`/forwardings/${hostId}/${id}`, data).finally(() => {
      forwardingsListCache.clear('forwarding:update')
    }),

  remove: (hostId: number, id: number): ReturnType<typeof api.delete> =>
    api.delete(`/forwardings/${hostId}/${id}`).finally(() => {
      forwardingsListCache.clear('forwarding:remove')
    }),

  clear: (reason = 'manual-clear'): void => forwardingsListCache.clear(reason),
}
