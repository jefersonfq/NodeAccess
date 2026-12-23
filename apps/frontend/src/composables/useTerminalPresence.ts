import { computed, onScopeDispose, ref, watch, type ComputedRef, type Ref } from 'vue'
import { sessionsService, type AccessMapSession } from '@/services/sessions.service'

export interface PresencePerson {
  user: AccessMapSession['user']
  sessions: AccessMapSession[]
}

interface TerminalPresence {
  people: ComputedRef<PresencePerson[]>
  notice: Ref<PresencePerson[]>
  loading: Ref<boolean>
  unavailable: Ref<boolean>
  ready: Ref<boolean>
  now: Ref<number>
  refresh: () => Promise<void>
  dismissNotice: () => void
}

export function useTerminalPresence(options: {
  hostId: Ref<number | null>
  tenantId: Ref<number | undefined>
  userId: Ref<number | undefined>
  allowed: Ref<boolean>
  active: Ref<boolean>
}): TerminalPresence {
  const sessions = ref<AccessMapSession[]>([])
  const loading = ref(false)
  const unavailable = ref(false)
  const ready = ref(false)
  const now = ref(Date.now())
  const notice = ref<PresencePerson[]>([])
  const visible = ref(document.visibilityState === 'visible')
  let generation = 0
  let disposed = false
  let inFlight = false
  let previousUsers: Set<number> | null = null
  let pollTimer: ReturnType<typeof setTimeout> | undefined
  let noticeTimer: ReturnType<typeof setTimeout> | undefined
  const enabled = computed(() => options.allowed.value && options.active.value && visible.value
    && options.hostId.value !== null && options.tenantId.value !== undefined && options.userId.value !== undefined)
  const people = computed<PresencePerson[]>(() => {
    const groups = new Map<number, PresencePerson>()
    for (const session of sessions.value) {
      const person = groups.get(session.user.id) ?? { user: session.user, sessions: [] }
      person.sessions.push(session)
      groups.set(session.user.id, person)
    }
    return [...groups.values()].map(person => ({
      ...person, sessions: [...person.sessions].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)),
    })).sort((a, b) => a.user.name.localeCompare(b.user.name))
  })

  function dismissNotice(): void {
    clearTimeout(noticeTimer)
    notice.value = []
  }

  function reset(): void {
    generation++
    clearTimeout(pollTimer)
    dismissNotice()
    sessions.value = []
    previousUsers = null
    ready.value = false
    loading.value = false
    unavailable.value = false
  }

  async function refresh(): Promise<void> {
    if (disposed || !enabled.value || inFlight) return
    clearTimeout(pollTimer)
    inFlight = true
    const requestGeneration = generation
    loading.value = !ready.value
    try {
      const { data } = await sessionsService.accessMap()
      if (disposed || requestGeneration !== generation) return
      const host = data.hosts.find(item => item.host.id === options.hostId.value
        && item.host.tenantId === options.tenantId.value)
      sessions.value = host?.sessions ?? []
      now.value = Date.now()
      const currentUsers = new Set(people.value.map(person => person.user.id))
      const entered = previousUsers === null ? [] : people.value.filter(person =>
        person.user.id !== options.userId.value && !previousUsers!.has(person.user.id))
      previousUsers = currentUsers
      unavailable.value = false
      ready.value = true
      if (entered.length) {
        dismissNotice()
        notice.value = entered
        noticeTimer = setTimeout(dismissNotice, 6000)
      }
    } catch {
      if (disposed || requestGeneration !== generation) return
      sessions.value = []
      unavailable.value = true
      ready.value = false
      previousUsers = null
      dismissNotice()
    } finally {
      inFlight = false
      if (!disposed && requestGeneration === generation) loading.value = false
      if (!disposed && enabled.value) {
        if (requestGeneration !== generation) void refresh()
        else pollTimer = setTimeout(() => { void refresh() }, 5000)
      }
    }
  }

  function visibilityChanged(): void {
    visible.value = document.visibilityState === 'visible'
  }
  document.addEventListener('visibilitychange', visibilityChanged)
  watch([options.hostId, options.tenantId, options.userId, options.allowed, options.active, visible], () => {
    reset()
    // Invalidate cached promises as well as local data across security contexts.
    sessionsService.clearAccessMapCache('terminal-presence-context')
    void refresh()
  }, { immediate: true, flush: 'sync' })
  onScopeDispose(() => {
    disposed = true
    reset()
    document.removeEventListener('visibilitychange', visibilityChanged)
  })
  return { people, notice, loading, unavailable, ready, now, refresh, dismissNotice }
}
