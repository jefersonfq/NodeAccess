import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { BACKEND_RECOVERED_EVENT } from '@/services/backend-recovery.service'

export interface LoadState {
  failed: Ref<boolean>
  loadedAt: Ref<Date | null>
  succeed: () => void
  fail: () => void
}

/** Remembers when a list last loaded and, after a failure, loads it again as soon as the connection is back. */
export function useLoadState(reload: () => unknown): LoadState {
  const failed = ref(false)
  const loadedAt = ref<Date | null>(null)
  const recover = (): void => { if (failed.value) void reload() }
  const events = ['online', BACKEND_RECOVERED_EVENT]
  onMounted(() => { for (const name of events) window.addEventListener(name, recover) })
  onBeforeUnmount(() => { for (const name of events) window.removeEventListener(name, recover) })
  return {
    failed, loadedAt,
    succeed: (): void => { failed.value = false; loadedAt.value = new Date() },
    fail: (): void => { failed.value = true },
  }
}
