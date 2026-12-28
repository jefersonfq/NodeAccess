<script setup lang="ts">
import { computed, ref } from 'vue'
import { NPopover, NText } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import type { AccessMapHost, AccessMapSession } from '@/services/sessions.service'
import UserAvatar from '@/components/UserAvatar.vue'

const props = defineProps<{
  presence: AccessMapHost
}>()

const { t } = useI18n()

interface PresenceUser {
  id: number
  name: string
  email: string
  avatarUrl: string | null
  avatarVersion: string | null
  sessions: AccessMapSession[]
}

const users = computed<PresenceUser[]>(() => {
  const byUser = new Map<number, PresenceUser>()
  for (const session of props.presence.sessions) {
    const existing = byUser.get(session.user.id)
    if (existing) {
      existing.sessions.push(session)
      continue
    }
    byUser.set(session.user.id, {
      ...session.user,
      sessions: [session],
    })
  }
  return Array.from(byUser.values()).sort((a, b) => a.name.localeCompare(b.name))
})

const open = ref(false)
const summaryLabel = computed(() => t('hosts.presence.summary', { count: props.presence.uniqueUsers }, props.presence.uniqueUsers))
</script>

<template>
  <NPopover
    v-model:show="open"
    trigger="hover"
    placement="top"
    :show-arrow="false"
    style="padding: 10px 12px; max-width: 280px;"
  >
    <template #trigger>
      <span
        class="host-presence-pill"
        tabindex="0"
        role="button"
        :aria-label="summaryLabel"
        :aria-expanded="open"
        data-host-presence-pill="true"
        :data-active-sessions="presence.activeSessions"
        :data-unique-users="presence.uniqueUsers"
        @blur="open = false"
        @keydown.esc.stop="open = false"
        @keydown.enter.stop.prevent="open = !open"
        @keydown.space.stop.prevent="open = !open"
      >
        <span
          class="host-presence-dot"
          aria-hidden="true"
        />
        <span class="host-presence-label">{{ summaryLabel }}</span>
      </span>
    </template>

    <div class="host-presence-popover">
      <NText
        strong
        class="host-presence-title"
      >
        {{ t('hosts.presence.title') }}
      </NText>
      <div class="host-presence-users">
        <div
          v-for="user in users"
          :key="user.id"
          class="host-presence-user"
        >
          <UserAvatar
            :user="user"
            :size="28"
          />
          <div class="host-presence-user-text">
            <div class="host-presence-user-name">
              {{ user.name }}
            </div>
            <div class="host-presence-user-meta">
              {{ user.email }} &middot; {{ t('hosts.presence.sessionCount', { count: user.sessions.length }) }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </NPopover>
</template>

<style scoped>
.host-presence-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  border-radius: 4px;
  color: var(--na-success-text);
  font-size: 12px;
  line-height: 18px;
  cursor: default;
}

.host-presence-pill:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

.host-presence-dot {
  width: 7px;
  height: 7px;
  flex: 0 0 auto;
  border-radius: 999px;
  background: #22c55e;
}

.host-presence-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.host-presence-popover {
  display: grid;
  gap: 8px;
}

.host-presence-title {
  display: block;
  font-size: 12px;
}

.host-presence-users {
  display: grid;
  gap: 8px;
}

.host-presence-user {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}

.host-presence-user-text {
  min-width: 0;
}

.host-presence-user-name {
  overflow: hidden;
  color: var(--n-text-color);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.host-presence-user-meta {
  overflow: hidden;
  color: var(--n-text-color-3);
  font-size: 11px;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
