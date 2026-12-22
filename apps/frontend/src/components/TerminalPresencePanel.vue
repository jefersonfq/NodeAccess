<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import UserAvatar from '@/components/UserAvatar.vue'
import type { PresencePerson } from '@/composables/useTerminalPresence'

defineProps<{
  people: PresencePerson[]
  userId?: number
  loading: boolean
  unavailable: boolean
  now: number
}>()
defineEmits<{ retry: [] }>()
const { t, locale } = useI18n()

function since(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(locale.value, {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  })
}
function elapsed(value: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / 60000))
  if (!Number.isFinite(minutes)) return '—'
  if (minutes < 1) return t('terminal.presence.justNow')
  if (minutes < 60) return t('terminal.presence.minutes', { count: minutes })
  return t('terminal.presence.hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })
}
</script>

<template>
  <section
    data-terminal-presence-panel
    class="presence-panel"
    :aria-label="t('terminal.presence.title')"
  >
    <p class="presence-hint">
      {{ t('terminal.presence.scope') }}
    </p>
    <div
      v-if="unavailable"
      role="status"
    >
      <p>{{ t('terminal.presence.error') }}</p>
      <NButton
        size="small"
        @click="$emit('retry')"
      >
        {{ t('terminal.presence.retry') }}
      </NButton>
    </div>
    <p
      v-else-if="loading"
      role="status"
    >
      {{ t('terminal.presence.loading') }}
    </p>
    <p
      v-else-if="!people.length"
      role="status"
    >
      {{ t('terminal.presence.empty') }}
    </p>
    <ul
      v-else
      class="presence-list"
    >
      <li
        v-for="person in people"
        :key="person.user.id"
        :data-terminal-presence-user="person.user.id"
      >
        <div class="presence-person">
          <UserAvatar
            :user="person.user"
            :size="30"
          />
          <div class="presence-name">
            <strong>{{ person.user.name }}</strong>
            <span v-if="person.user.id === userId"> · {{ t('terminal.presence.you') }}</span>
            <div class="presence-hint">
              {{ t('terminal.presence.sessions', { count: person.sessions.length }) }}
            </div>
          </div>
        </div>
        <details v-if="person.sessions.length > 1">
          <summary>{{ t('terminal.presence.sessionDetails') }}</summary>
          <p
            v-for="session in person.sessions"
            :key="session.id"
            :data-terminal-presence-session="session.id"
          >
            {{ t('terminal.presence.since', { time: since(session.startedAt) }) }}
            · {{ elapsed(session.startedAt, now) }}
          </p>
        </details>
        <p
          v-else
          :data-terminal-presence-session="person.sessions[0].id"
        >
          {{ t('terminal.presence.since', { time: since(person.sessions[0].startedAt) }) }}
          · {{ elapsed(person.sessions[0].startedAt, now) }}
        </p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.presence-panel { padding: 16px; overflow: auto; font-size: 12px; }
.presence-hint { color: var(--na-text-muted, #9ca3af); font-size: 11px; margin: 0 0 12px; }
.presence-list { list-style: none; margin: 0; padding: 0; }
.presence-list > li { padding: 12px 0; border-bottom: 1px solid var(--na-border, #6b728040); }
.presence-person { display: flex; gap: 8px; align-items: center; }
.presence-name { min-width: 0; overflow-wrap: anywhere; }
.presence-name .presence-hint { margin: 2px 0 0; }
summary { cursor: pointer; margin-top: 8px; }
</style>
