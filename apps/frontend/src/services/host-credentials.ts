import type { HostPublic } from '@nodeaccess/shared'

/**
 * NA-0210: user stored for a graphical host. RDP keeps an optional trimmed user (sent to the
 * remote login by the gateway); other graphical protocols have none.
 */
export function graphicalHostUser(protocol: HostPublic['accessProtocol'], user: string | null | undefined): string {
  return protocol === 'rdp' ? (user ?? '').trim() : ''
}
