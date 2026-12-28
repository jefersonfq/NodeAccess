<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { listHostLinkVariables } from '@nodeaccess/shared'

/** Content of the "?" on the Links screen. The variables come from the code that resolves them. */
const { t } = useI18n()
const variables = listHostLinkVariables()
</script>

<template>
  <div class="link-help">
    <h3>{{ t('linksPage.tabs.shortcuts') }}</h3>
    <p>{{ t('linksPage.help.shortcuts') }}</p>
    <ol>
      <li
        v-for="step in ['create', 'see', 'open']"
        :key="step"
      >
        {{ t(`linksPage.help.steps.${step}`) }}
      </li>
    </ol>
    <ul>
      <li
        v-for="variable in variables"
        :key="variable"
      >
        <code>{{ variable }}</code>
      </li>
    </ul>
    <h3>{{ t('linksPage.help.examplesTitle') }}</h3>
    <dl>
      <dt>{{ t('linksPage.help.dashboard') }}</dt>
      <dd><code v-text="'https://grafana.example/d/host?var={{HOST.NAME}}'" /></dd>
      <dt>{{ t('linksPage.help.ticket') }}</dt>
      <dd><code v-text="'https://jira.example/issues?ip={{HOST.IP}}'" /></dd>
    </dl>
    <p>{{ t('linksPage.help.sync') }}</p>
    <h3>{{ t('linksPage.tabs.temporary') }}</h3>
    <dl>
      <template
        v-for="kind in ['live', 'authenticated', 'public_once']"
        :key="kind"
      >
        <dt>{{ t(`linksPage.kind.${kind}`) }}</dt>
        <dd>{{ t(`linksPage.help.kind.${kind}`) }}</dd>
      </template>
    </dl>
  </div>
</template>

<style scoped>
.link-help { color: var(--na-text-muted); font-size: 14px; line-height: 1.6; }
.link-help h3 { margin: 20px 0 6px; color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.link-help h3:first-child { margin-top: 0; }
.link-help p, .link-help dl, .link-help dd { margin: 0; }
.link-help ol { margin: 8px 0 0; padding-left: 20px; list-style: decimal; }
.link-help ul { margin: 4px 0 0; padding-left: 40px; list-style: disc; }
.link-help dt { margin-top: 10px; color: var(--na-text); font-weight: 500; }
.link-help dl + p { margin-top: 12px; }
.link-help code { color: var(--na-text); font-size: 12px; overflow-wrap: anywhere; }
</style>
