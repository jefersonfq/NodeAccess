import { ref } from 'vue'

/** Subjects explained once, on the screen where they matter. Each one opens its section of the Security Center. */
export type ContextNoticeTopic = 'credentials' | 'audit'

export const seenNotices = ref<string[]>([])
/** False until the account preferences arrive, so a notice already closed never flashes on the screen. */
export const noticesReady = ref(false)

export function resetNotices(): void {
  seenNotices.value = []
  noticesReady.value = false
}

export function applySeenNotices(topics: string[] | undefined): void {
  seenNotices.value = [...(topics ?? [])]
}

export function markNoticeSeen(topic: ContextNoticeTopic): void {
  if (!seenNotices.value.includes(topic)) seenNotices.value = [...seenNotices.value, topic]
}
