import { isIPv4 } from 'node:net'

type Endpoint = { address: string; port: number }
type Targets = Endpoint & { secondary?: Endpoint }

function privateEndpoint(value: unknown): value is Endpoint {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const endpoint = value as Record<string, unknown>
  if (Object.keys(endpoint).some(key => key !== 'address' && key !== 'port')
    || typeof endpoint.address !== 'string' || !isIPv4(endpoint.address)
    || typeof endpoint.port !== 'number' || !Number.isInteger(endpoint.port) || endpoint.port < 1 || endpoint.port > 65535) return false
  const [first, second] = endpoint.address.split('.').map(Number)
  return first === 127 || first === 10 || (first === 172 && second! >= 16 && second! <= 31) || (first === 192 && second === 168)
}

/** UDP is a synthetic-test facility, never an operational transport. */
export function radiusUdpLabAllowed(targets?: Targets): boolean {
  if (process.env.NODE_ENV !== 'test' || process.env.AUTH_RADIUS_UDP_LAB !== 'true') return false
  const raw = process.env.AUTH_RADIUS_UDP_LAB_ENDPOINTS
  if (!raw || raw.length > 8192) return false
  let entries: unknown
  try { entries = JSON.parse(raw) } catch { return false }
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 64 || !entries.every(privateEndpoint)) return false
  if (!targets) return true
  const matches = (endpoint: Endpoint): boolean => entries.some(allowed => allowed.address === endpoint.address && allowed.port === endpoint.port)
  return matches(targets) && (!targets.secondary || matches(targets.secondary))
}
