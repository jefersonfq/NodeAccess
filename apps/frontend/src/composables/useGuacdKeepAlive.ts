import { onBeforeUnmount } from 'vue'
import { GUACD_KEEPALIVE_INTERVAL_MS, startGuacdKeepAlive, type GuacdKeepAliveTimers } from '@/services/graphical-guacd-client'

/**
 * NA-0210: keeps a graphical guacd session alive while connected. `start` restarts cleanly,
 * `stop` is idempotent, and the keep-alive always stops when the owning component unmounts.
 */
export function useGuacdKeepAlive(send: (data: string) => void, timers?: GuacdKeepAliveTimers): {
  start: () => void
  stop: () => void
  isRunning: () => boolean
} {
  let stopCurrent: (() => void) | null = null
  const stop = (): void => {
    stopCurrent?.()
    stopCurrent = null
  }
  const start = (): void => {
    stop()
    stopCurrent = startGuacdKeepAlive(send, GUACD_KEEPALIVE_INTERVAL_MS, timers)
  }
  onBeforeUnmount(stop)
  return { start, stop, isRunning: () => stopCurrent !== null }
}
