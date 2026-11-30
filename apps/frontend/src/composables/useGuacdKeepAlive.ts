import { onBeforeUnmount, watch } from 'vue'
import { GUACD_KEEPALIVE_INTERVAL_MS, startGuacdKeepAlive, type GuacdKeepAliveTimers } from '@/services/graphical-guacd-client'

/**
 * NA-0210: keeps a graphical guacd session alive while connected. With `active`, it starts and
 * stops by itself; `start` restarts cleanly, `stop` is idempotent, and it always stops on unmount.
 */
export function useGuacdKeepAlive(send: (data: string) => void, active?: () => boolean, timers?: GuacdKeepAliveTimers): {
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
  if (active) watch(active, isActive => { if (isActive) start(); else stop() }, { immediate: true })
  onBeforeUnmount(stop)
  return { start, stop, isRunning: () => stopCurrent !== null }
}
