import { ref } from 'vue'

/** Whether "Espelhar Entrada" (Mirror Input) is active. */
export const broadcastEnabled = ref(false)

/** tabId → function that sends raw bytes to that terminal's WebSocket */
const senders = new Map<string, (data: Uint8Array) => void>()

/** Panes currently on screen. Empty by default: without a visible layout nothing is mirrored. */
let targets: ReadonlySet<string> = new Set()

export function setBroadcastTargets(tabIds: Iterable<string>): void {
  targets = new Set(tabIds)
}

export function registerBroadcastSender(tabId: string, send: (data: Uint8Array) => void): void {
  senders.set(tabId, send)
}

export function unregisterBroadcastSender(tabId: string): void {
  senders.delete(tabId)
}

/**
 * Sends `data` to the other panes visible in the split. Tabs outside it never receive mirrored input.
 * No-op when broadcastEnabled is false or the source itself is not visible.
 */
export function broadcastInput(data: Uint8Array, sourceTabId: string): void {
  if (!broadcastEnabled.value || !targets.has(sourceTabId)) return
  for (const [tabId, send] of senders) {
    if (tabId !== sourceTabId && targets.has(tabId)) send(data)
  }
}
