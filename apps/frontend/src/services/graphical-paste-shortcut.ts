// NA-0217: Ctrl+V / Shift+Insert / Cmd+V in a graphical session must deliver the *local* clipboard before the
// shortcut reaches the remote side. The keydown is left to the browser so it fires `paste` (no permission prompt);
// if no `paste` arrives, the async Clipboard API is tried and, failing that, the shortcut is replayed alone.

export interface PasteShortcutKeyEvent {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  shiftKey?: boolean
  altKey?: boolean
}

export function isPasteShortcut(event: PasteShortcutKeyEvent): boolean {
  if (event.altKey) return false
  if (event.key === 'Insert') return Boolean(event.shiftKey) && !event.ctrlKey && !event.metaKey
  return event.key.toLowerCase() === 'v' && Boolean(event.ctrlKey || event.metaKey) && !event.shiftKey
}

export interface PasteShortcutDeps {
  sendClipboardText: (text: string) => void
  sendKey: (keysym: number, pressed: boolean) => void
  readClipboardText?: () => Promise<string>
  /** Delay before replaying the shortcut; RDP fetches announced clipboard data on demand. */
  replayDelayMs: () => number
  onReadDenied: () => void
  /** Whether the remote side currently holds this key (used to re-press a modifier released too early). */
  isRemoteKeyPressed?: (keysym: number) => boolean
  setTimer?: (callback: () => void, ms: number) => TimerHandle
  clearTimer?: (id: TimerHandle) => void
}

type TimerHandle = ReturnType<typeof setTimeout> | number

/** What the graphical session exposes to the paste shortcut (kept small so the view only wires callbacks). */
export interface GraphicalPasteSessionBridge {
  isConnected: () => boolean
  isRdp: () => boolean
  sendKeyInstruction: (keysym: number, pressed: boolean) => void
  sendClipboardText: (text: string) => void
  isRemoteKeyPressed: (keysym: number) => boolean
  onReadDenied: () => void
  clipboard?: Pick<Clipboard, 'readText'> | null
}

export type PasteKeyResult = 'pending' | 'swallowed' | 'forward'

const CONTROL_KEYSYMS = [0xffe3, 0xffe4]
const SHIFT_KEYSYMS = [0xffe1, 0xffe2]

function sameLetterKeysyms(keysym: number): number[] {
  if (keysym >= 0x41 && keysym <= 0x5a) return [keysym, keysym + 0x20]
  if (keysym >= 0x61 && keysym <= 0x7a) return [keysym, keysym - 0x20]
  return [keysym]
}

export const PASTE_EVENT_WAIT_MS = 300
export const RDP_PASTE_REPLAY_DELAY_MS = 120

export class GraphicalPasteShortcut {
  private pending: { keysym: number; modifiers: number[] | null; timer: TimerHandle } | null = null
  private readonly swallowedKeyups = new Set<number>()
  private readonly setTimer: (callback: () => void, ms: number) => TimerHandle
  private readonly clearTimer: (id: TimerHandle) => void

  constructor(private readonly deps: PasteShortcutDeps, private readonly eventWaitMs = PASTE_EVENT_WAIT_MS) {
    this.setTimer = deps.setTimer ?? ((callback, ms): TimerHandle => globalThis.setTimeout(callback, ms))
    this.clearTimer = deps.clearTimer ?? ((id): void => globalThis.clearTimeout(id))
  }

  get isPending(): boolean {
    return this.pending !== null
  }

  /** Returns `pending` when the browser must keep the keydown (no preventDefault) so it fires `paste`. */
  handleKey(event: PasteShortcutKeyEvent, keysym: number, pressed: boolean): PasteKeyResult {
    if (pressed && isPasteShortcut(event)) {
      this.begin(keysym, event.key === 'Insert' ? SHIFT_KEYSYMS : event.ctrlKey ? CONTROL_KEYSYMS : null)
      return 'pending'
    }
    // A keyup may never arrive (macOS drops V's keyup while Cmd is held) or arrive with another case:
    // a new press of the same letter, or a keyup of either case, clears the swallowed entry.
    const variants = sameLetterKeysyms(keysym)
    if (pressed) {
      for (const variant of variants) this.swallowedKeyups.delete(variant)
      return 'forward'
    }
    if (variants.some((variant) => this.swallowedKeyups.has(variant))) {
      for (const variant of variants) this.swallowedKeyups.delete(variant)
      return 'swallowed'
    }
    return 'forward'
  }

  /** Returns true when the paste completed a pending shortcut; otherwise the caller sends the text itself. */
  handlePaste(text: string): boolean {
    if (!this.pending) return false
    this.finish(text || null)
    return true
  }

  reset(): void {
    this.clearPending()
    this.swallowedKeyups.clear()
  }

  private begin(keysym: number, modifiers: number[] | null): void {
    this.clearPending()
    this.swallowedKeyups.add(keysym)
    const timer = this.setTimer(() => this.fallback(), this.eventWaitMs)
    this.pending = { keysym, modifiers, timer }
  }

  private fallback(): void {
    const read = this.deps.readClipboardText
    if (!read) {
      this.finish(null)
      return
    }
    read()
      .then((text) => this.finish(text || null))
      .catch(() => {
        this.deps.onReadDenied()
        this.finish(null)
      })
  }

  private clearPending(): { keysym: number; modifiers: number[] | null } | null {
    const pending = this.pending
    if (pending) this.clearTimer(pending.timer)
    this.pending = null
    return pending
  }

  private finish(text: string | null): void {
    const pending = this.clearPending()
    if (!pending) return
    if (text) this.deps.sendClipboardText(text.replace(/\r\n/g, '\n'))
    const replay = (): void => {
      // If the modifier was released before the replay (slow fallback), press it again for the shortcut only.
      const isPressed = this.deps.isRemoteKeyPressed
      const missingModifier = pending.modifiers && isPressed && !pending.modifiers.some((key) => isPressed(key))
        ? pending.modifiers[0]
        : null
      if (missingModifier !== null) this.deps.sendKey(missingModifier, true)
      this.deps.sendKey(pending.keysym, true)
      this.deps.sendKey(pending.keysym, false)
      if (missingModifier !== null) this.deps.sendKey(missingModifier, false)
    }
    const delay = this.deps.replayDelayMs()
    if (delay > 0) this.setTimer(replay, delay)
    else replay()
  }
}

export function createSessionPasteShortcut(bridge: GraphicalPasteSessionBridge): GraphicalPasteShortcut {
  const clipboard = bridge.clipboard
  return new GraphicalPasteShortcut({
    sendClipboardText: (text): void => {
      if (bridge.isConnected()) bridge.sendClipboardText(text)
    },
    sendKey: (keysym, pressed): void => {
      if (bridge.isConnected()) bridge.sendKeyInstruction(keysym, pressed)
    },
    readClipboardText: clipboard?.readText ? (): Promise<string> => clipboard.readText() : undefined,
    replayDelayMs: (): number => (bridge.isRdp() ? RDP_PASTE_REPLAY_DELAY_MS : 0),
    onReadDenied: bridge.onReadDenied,
    isRemoteKeyPressed: bridge.isRemoteKeyPressed,
  })
}
