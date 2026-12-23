import type { PortForwarding } from './portForwarding.service'
import type { TunnelInfo } from './tunnel.service'

type Endpoint = Pick<TunnelInfo, 'assignedLocalPort'>
export function tunnelEndpoint(tunnel: Endpoint): string {
  return '127.0.0.1:' + tunnel.assignedLocalPort
}

export function matchesForwarding(tunnel: Pick<TunnelInfo,
  'portForwardingId' | 'hostId' | 'requestedLocalPort' | 'remoteHost' | 'remotePort' | 'bindAddress'>,
  saved: PortForwarding): boolean {
  return (tunnel.portForwardingId === undefined || tunnel.portForwardingId === saved.id)
    && tunnel.hostId === saved.hostId && tunnel.requestedLocalPort === saved.localPort
    && tunnel.remoteHost === saved.remoteHost && tunnel.remotePort === saved.remotePort
    && tunnel.bindAddress === saved.bindAddress
}
