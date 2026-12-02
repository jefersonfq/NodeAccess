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
  setTimer?: (callback: () => void, ms: number) => TimerHandle
  clearTimer?: (id: TimerHandle) => void
}

type TimerHandle = ReturnType<typeof setTimeout> | number

export type PasteKeyResult = 'pending' | 'swallowed' | 'forward'

export const PASTE_EVENT_WAIT_MS = 300
export const RDP_PASTE_REPLAY_DELAY_MS = 120

export class GraphicalPasteShortcut {
  private pending: { keysym: number; timer: TimerHandle } | null = null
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
      this.begin(keysym)
      return 'pending'
    }
    if (!pressed && this.swallowedKeyups.delete(keysym)) return 'swallowed'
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

  private begin(keysym: number): void {
    this.clearPending()
    this.swallowedKeyups.add(keysym)
    const timer = this.setTimer(() => this.fallback(), this.eventWaitMs)
    this.pending = { keysym, timer }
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

  private clearPending(): { keysym: number } | null {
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
      this.deps.sendKey(pending.keysym, true)
      this.deps.sendKey(pending.keysym, false)
    }
    const delay = this.deps.replayDelayMs()
    if (delay > 0) this.setTimer(replay, delay)
    else replay()
  }
}
