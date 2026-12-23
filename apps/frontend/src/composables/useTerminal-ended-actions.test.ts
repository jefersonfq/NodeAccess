import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { useTerminal } from './useTerminal'

const mocks = vi.hoisted(() => ({
  cleanup: [] as Array<() => void>,
  term: { mount: vi.fn(), fit: vi.fn(() => ({ cols: 80, rows: 24 })), onSelectionChange: vi.fn(), attachShortcuts: vi.fn(), onScroll: vi.fn(), onBinary: vi.fn(() => ({ dispose: vi.fn() })), onData: vi.fn(() => ({ dispose: vi.fn() })), dispose: vi.fn(), writeln: vi.fn(), write: vi.fn(), cols: 80, rows: 24 },
}))
vi.mock('vue', async () => ({ ...await vi.importActual('vue'), onUnmounted: (fn: () => void) => mocks.cleanup.push(fn) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ accessToken: `x.${btoa(JSON.stringify({ exp: 4102444800 }))}.x` }) }))
vi.mock('@/services/auth-session.service', () => ({ handleExpiredSession: vi.fn() }))
vi.mock('@/services/app-events.service', () => ({ TERMINAL_HIGHLIGHTS_CHANGED_EVENT: 'nodeaccess:terminal-highlights-changed' }))
vi.mock('./terminal-preferences', () => ({ termSettings: { fontSize: 14, fontFamily: 'monospace', theme: 'dark' } }))
vi.mock('@/terminal/xterm-adapter', () => ({ createXtermAdapter: () => mocks.term }))
vi.mock('@/services/terminal-highlight.service', () => ({ terminalHighlightService: { effective: vi.fn(() => new Promise(() => {})), telemetry: vi.fn(), invalidate: vi.fn() } }))
vi.mock('@/terminal/terminal-highlighter', () => ({ TerminalHighlighter: class { setRules = vi.fn(); dispose = vi.fn() } }))

class Socket {
  static OPEN = 1
  static instances: Socket[] = []
  readyState = 1
  onmessage?: (event: { data: unknown }) => void
  onclose?: () => void
  onerror?: () => void
  send = vi.fn()
  close = vi.fn()
  constructor() { Socket.instances.push(this) }
}

let scope: ReturnType<typeof effectScope>
beforeEach(() => {
  vi.clearAllMocks(); mocks.cleanup.length = 0; Socket.instances.length = 0
  scope = effectScope()
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { hostname: 'localhost' }, clearInterval, setInterval, setTimeout, clearTimeout }))
  vi.stubGlobal('location', { protocol: 'http:', host: 'localhost' })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('WebSocket', Socket)
})
afterEach(() => { mocks.cleanup.splice(0).forEach(fn => fn()); scope.stop(); vi.unstubAllGlobals() })

function mounted(endedActions = true, hint = () => 'HINT-R-X-S') {
  const terminal = scope.run(() => useTerminal())!
  terminal.mount({ getBoundingClientRect: () => ({ width: 800, height: 600 }) } as HTMLElement, { endedActions, endedActionsHint: hint })
  return terminal
}
const written = (): string[] => mocks.term.writeln.mock.calls.map(([line]) => String(line))
const hintLines = (): string[] => written().filter(line => line.includes('HINT-R-X-S'))
const control = (socket: Socket, message: object): void => socket.onmessage?.({ data: JSON.stringify(message) })

describe('terminal ended-session actions hint', () => {
  it('writes the hint below an authentication error, once per attempt', async () => {
    const terminal = mounted()
    await terminal.connect(42)
    const socket = Socket.instances.at(-1)!
    control(socket, { type: 'error', message: 'Falha ao conectar ao host final: All configured authentication methods failed', code: 'AUTH_FAILED' })
    socket.onclose?.()
    socket.onerror?.()
    expect(terminal.status.value).toBe('error')
    expect(terminal.errorCode.value).toBe('AUTH_FAILED')
    const lines = written()
    const errorIndex = lines.findIndex(line => line.includes('All configured authentication methods failed'))
    expect(errorIndex).toBeGreaterThanOrEqual(0)
    expect(lines.findIndex(line => line.includes('HINT-R-X-S'))).toBeGreaterThan(errorIndex)
    expect(hintLines()).toHaveLength(1)
  })

  it('writes the hint again after a new attempt and on remote close', async () => {
    const terminal = mounted()
    await terminal.connect(42)
    control(Socket.instances.at(-1)!, { type: 'error', message: 'boom' })
    await terminal.connect(42)
    const socket = Socket.instances.at(-1)!
    control(socket, { type: 'connected', sessionId: 7 })
    control(socket, { type: 'closed', message: 'logout' })
    expect(terminal.status.value).toBe('closed')
    expect(hintLines()).toHaveLength(2)
  })

  it('writes the hint when the socket drops after connecting', async () => {
    const terminal = mounted()
    await terminal.connect(42)
    const socket = Socket.instances.at(-1)!
    control(socket, { type: 'connected', sessionId: 7 })
    socket.onclose?.()
    expect(terminal.status.value).toBe('closed')
    expect(hintLines()).toHaveLength(1)
  })

  it('does not write the hint without ended actions or after an intentional disconnect', async () => {
    const terminal = mounted(false)
    await terminal.connect(42)
    control(Socket.instances.at(-1)!, { type: 'error', message: 'boom' })
    expect(hintLines()).toHaveLength(0)
    const other = mounted()
    await other.connect(42)
    other.disconnect()
    Socket.instances.at(-1)!.onclose?.()
    expect(hintLines()).toHaveLength(0)
  })
})
