<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** Content of the "?" on the Agents screen. */
const { t } = useI18n()
const SECTIONS = [
  { title: 'agents.help.modesTitle', items: ['user', 'service'], path: 'modes', label: 'label' },
  { title: 'agents.help.statusesTitle', items: ['online', 'offline', 'revoked'], path: 'statuses', label: 'label' },
  { title: 'agents.help.fieldsTitle', items: ['status', 'mode', 'default', 'diagnostics', 'heartbeat', 'testHost', 'token'], path: 'fields', label: 'title' },
]
</script>

<template>
  <div class="agent-help">
    <p>{{ t('agents.help.subtitle') }}</p>
    <ul>
      <li
        v-for="item in ['online', 'mode', 'test']"
        :key="item"
      >
        <strong>{{ t(`agents.help.quick.${item}.title`) }}</strong>: {{ t(`agents.help.quick.${item}.description`) }}
      </li>
    </ul>
    <template
      v-for="section in SECTIONS"
      :key="section.path"
    >
      <h3>{{ t(section.title) }}</h3>
      <dl>
        <template
          v-for="item in section.items"
          :key="item"
        >
          <dt>{{ t(`agents.help.${section.path}.${item}.${section.label}`) }}</dt>
          <dd>{{ t(`agents.help.${section.path}.${item}.description`) }}</dd>
        </template>
      </dl>
    </template>
  </div>
</template>

<style scoped>
.agent-help { color: var(--na-text-muted); font-size: 14px; line-height: 1.6; }
.agent-help p, .agent-help dl, .agent-help dd { margin: 0; }
.agent-help h3 { margin: 20px 0 0; color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.agent-help ul { margin: 8px 0 0; padding-left: 20px; list-style: disc; }
.agent-help strong, .agent-help dt { color: var(--na-text); font-weight: 500; }
.agent-help dt { margin-top: 10px; }
</style>
