import { describe, expect, it, vi } from 'vitest'
import { createSessionPasteShortcut, GraphicalPasteShortcut, isPasteShortcut, type PasteShortcutDeps } from './graphical-paste-shortcut'

const V = 0x76
const INSERT = 0xff63

function setup(overrides: Partial<PasteShortcutDeps> = {}) {
  const timers: Array<{ id: number; callback: () => void; ms: number; cleared: boolean }> = []
  const calls: string[] = []
  const deps: PasteShortcutDeps = {
    sendClipboardText: (text) => calls.push(`clipboard:${text}`),
    sendKey: (keysym, pressed) => calls.push(`key:${keysym.toString(16)}:${pressed ? 1 : 0}`),
    replayDelayMs: () => 0,
    onReadDenied: () => calls.push('denied'),
    setTimer: (callback, ms) => { const id = timers.length + 1; timers.push({ id, callback, ms, cleared: false }); return id },
    clearTimer: (id) => { const timer = timers.find((t) => t.id === id); if (timer) timer.cleared = true },
    ...overrides,
  }
  const runTimers = (): void => { for (const timer of timers.splice(0)) if (!timer.cleared) timer.callback() }
  return { shortcut: new GraphicalPasteShortcut(deps), calls, timers, runTimers }
}

describe('isPasteShortcut', () => {
  it('recognises Ctrl+V, Cmd+V and Shift+Insert only', () => {
    expect(isPasteShortcut({ key: 'v', ctrlKey: true })).toBe(true)
    expect(isPasteShortcut({ key: 'V', ctrlKey: true })).toBe(true)
    expect(isPasteShortcut({ key: 'v', metaKey: true })).toBe(true)
    expect(isPasteShortcut({ key: 'Insert', shiftKey: true })).toBe(true)
    expect(isPasteShortcut({ key: 'v' })).toBe(false)
    expect(isPasteShortcut({ key: 'V', ctrlKey: true, shiftKey: true })).toBe(false)
    expect(isPasteShortcut({ key: 'v', ctrlKey: true, altKey: true })).toBe(false)
    expect(isPasteShortcut({ key: 'Insert', shiftKey: true, ctrlKey: true })).toBe(false)
    expect(isPasteShortcut({ key: 'Insert' })).toBe(false)
    expect(isPasteShortcut({ key: 'c', ctrlKey: true })).toBe(false)
  })
})

describe('GraphicalPasteShortcut', () => {
  it('sends the pasted text before replaying the shortcut and swallows the keyup', () => {
    const { shortcut, calls, timers } = setup()
    expect(shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)).toBe('pending')
    expect(shortcut.isPending).toBe(true)
    expect(shortcut.handlePaste('linha 1\r\nlinha 2')).toBe(true)
    expect(calls).toEqual(['clipboard:linha 1\nlinha 2', 'key:76:1', 'key:76:0'])
    expect(timers[0]?.cleared).toBe(true)
    expect(shortcut.handleKey({ key: 'v', ctrlKey: true }, V, false)).toBe('swallowed')
    expect(shortcut.handleKey({ key: 'v', ctrlKey: true }, V, false)).toBe('forward')
  })

  it('replays the shortcut alone when the paste event carries no text', () => {
    const { shortcut, calls } = setup()
    shortcut.handleKey({ key: 'Insert', shiftKey: true }, INSERT, true)
    expect(shortcut.handlePaste('')).toBe(true)
    expect(calls).toEqual(['key:ff63:1', 'key:ff63:0'])
  })

  it('lets the caller handle a paste with no pending shortcut', () => {
    const { shortcut, calls } = setup()
    expect(shortcut.handlePaste('texto')).toBe(false)
    expect(shortcut.handleKey({ key: 'a' }, 0x61, true)).toBe('forward')
    expect(calls).toEqual([])
  })

  it('falls back to the Clipboard API when no paste event arrives', async () => {
    const readClipboardText = vi.fn().mockResolvedValue('do clipboard')
    const { shortcut, calls, runTimers } = setup({ readClipboardText })
    shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
    runTimers()
    await vi.waitFor(() => expect(calls).toEqual(['clipboard:do clipboard', 'key:76:1', 'key:76:0']))
    expect(shortcut.handlePaste('tarde demais')).toBe(false)
  })

  it('reports a denied read and still replays the shortcut', async () => {
    const { shortcut, calls, runTimers } = setup({ readClipboardText: () => Promise.reject(new Error('denied')) })
    shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
    runTimers()
    await vi.waitFor(() => expect(calls).toEqual(['denied', 'key:76:1', 'key:76:0']))
  })

  it('replays the shortcut alone when the Clipboard API is unavailable', () => {
    const { shortcut, calls, runTimers } = setup()
    shortcut.handleKey({ key: 'v', metaKey: true }, V, true)
    runTimers()
    expect(calls).toEqual(['key:76:1', 'key:76:0'])
  })

  it('delays the replay for RDP so the server can fetch the announced clipboard', () => {
    const { shortcut, calls, timers, runTimers } = setup({ replayDelayMs: () => 120 })
    shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
    shortcut.handlePaste('rdp')
    expect(calls).toEqual(['clipboard:rdp'])
    expect(timers.at(-1)?.ms).toBe(120)
    runTimers()
    expect(calls).toEqual(['clipboard:rdp', 'key:76:1', 'key:76:0'])
  })

  it('reset drops the pending shortcut and swallowed keyups', () => {
    const { shortcut, calls, runTimers } = setup()
    shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
    shortcut.reset()
    runTimers()
    expect(shortcut.isPending).toBe(false)
    expect(shortcut.handleKey({ key: 'v', ctrlKey: true }, V, false)).toBe('forward')
    expect(calls).toEqual([])
  })

  it('clears a swallowed keyup on a new press or a keyup of the other case', () => {
    const { shortcut } = setup()
    shortcut.handleKey({ key: 'v', metaKey: true }, V, true)
    shortcut.handlePaste('x')
    // macOS: no keyup for V while Cmd is held; the next plain v must reach the remote side normally.
    expect(shortcut.handleKey({ key: 'v' }, V, true)).toBe('forward')
    expect(shortcut.handleKey({ key: 'v' }, V, false)).toBe('forward')
    shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
    shortcut.handlePaste('x')
    // CapsLock with Ctrl already released: keyup arrives as uppercase V.
    expect(shortcut.handleKey({ key: 'V' }, 0x56, false)).toBe('swallowed')
    expect(shortcut.handleKey({ key: 'v' }, V, false)).toBe('forward')
  })

  it('re-presses Ctrl when it was released before the replay', () => {
    const pressed = new Set<number>()
    const { shortcut, calls, runTimers } = setup({ isRemoteKeyPressed: (keysym) => pressed.has(keysym) })
    shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
    runTimers()
    expect(calls).toEqual(['key:ffe3:1', 'key:76:1', 'key:76:0', 'key:ffe3:0'])
  })

  it('does not add a modifier that is still held', () => {
    const pressed = new Set<number>([0xffe1])
    const { shortcut, calls } = setup({ isRemoteKeyPressed: (keysym) => pressed.has(keysym) })
    shortcut.handleKey({ key: 'Insert', shiftKey: true }, INSERT, true)
    shortcut.handlePaste('')
    expect(calls).toEqual(['key:ff63:1', 'key:ff63:0'])
  })

  it('uses window timers by default', () => {
    vi.useFakeTimers()
    try {
      const calls: string[] = []
      const shortcut = new GraphicalPasteShortcut({
        sendClipboardText: () => calls.push('clipboard'),
        sendKey: (_keysym, pressed) => calls.push(pressed ? 'down' : 'up'),
        replayDelayMs: () => 0,
        onReadDenied: () => calls.push('denied'),
      })
      shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
      vi.advanceTimersByTime(300)
      expect(calls).toEqual(['down', 'up'])
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('createSessionPasteShortcut', () => {
  function bridge(overrides: { connected?: boolean; rdp?: boolean; clipboard?: { readText: () => Promise<string> } | null } = {}) {
    const calls: string[] = []
    const held = new Set<number>([0xffe3])
    const shortcut = createSessionPasteShortcut({
      isConnected: () => overrides.connected ?? true,
      isRdp: () => overrides.rdp ?? false,
      sendKeyInstruction: (keysym, pressed) => calls.push(`key:${keysym.toString(16)}:${pressed ? 1 : 0}`),
      sendClipboardText: (text) => calls.push(`clipboard:${text}`),
      isRemoteKeyPressed: (keysym) => held.has(keysym),
      onReadDenied: () => calls.push('denied'),
      clipboard: overrides.clipboard === undefined ? null : overrides.clipboard,
    })
    return { shortcut, calls }
  }

  it('wires a VNC paste immediately while connected', () => {
    const { shortcut, calls } = bridge()
    shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
    shortcut.handlePaste('vnc')
    expect(calls).toEqual(['clipboard:vnc', 'key:76:1', 'key:76:0'])
  })

  it('delays the RDP replay and drops input once disconnected', () => {
    vi.useFakeTimers()
    try {
      let connected = true
      const calls: string[] = []
      const shortcut = createSessionPasteShortcut({
        isConnected: () => connected,
        isRdp: () => true,
        sendKeyInstruction: (keysym, pressed) => calls.push(`key:${keysym.toString(16)}:${pressed ? 1 : 0}`),
        sendClipboardText: (text) => calls.push(`clipboard:${text}`),
        isRemoteKeyPressed: () => true,
        onReadDenied: () => calls.push('denied'),
      })
      shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
      shortcut.handlePaste('rdp')
      connected = false
      vi.advanceTimersByTime(120)
      expect(calls).toEqual(['clipboard:rdp'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('reads the browser clipboard when no paste event arrives', async () => {
    vi.useFakeTimers()
    try {
      const { shortcut, calls } = bridge({ clipboard: { readText: () => Promise.resolve('') } })
      shortcut.handleKey({ key: 'v', ctrlKey: true }, V, true)
      await vi.advanceTimersByTimeAsync(300)
      expect(calls).toEqual(['key:76:1', 'key:76:0'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not swallow keyups of non-letter keys that were never held back', () => {
    const { shortcut } = bridge()
    expect(shortcut.handleKey({ key: 'Insert' }, INSERT, false)).toBe('forward')
    expect(shortcut.handleKey({ key: 'Enter' }, 0xff0d, true)).toBe('forward')
  })
})
