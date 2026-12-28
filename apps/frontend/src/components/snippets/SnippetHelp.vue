<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/** Content of the "?" on the Snippets screen. */
const i18n = useI18n()
const { t } = i18n
const examples = computed<Array<{ title: string; cmd: string; desc: string }>>(() => i18n.tm('snippetsPage.help.examples'))
</script>

<template>
  <div class="snippet-help">
    <p>{{ t('snippetsPage.help.desc') }}</p>
    <h3>{{ t('snippetsPage.help.flowTitle') }}</h3>
    <ol>
      <li
        v-for="step in 3"
        :key="step"
      >
        {{ t(`snippetsPage.help.flow${step}`) }}
      </li>
    </ol>
    <h3>{{ t('snippetsPage.help.scopeTitle') }}</h3>
    <ul>
      <li><strong>{{ t('snippets.scopeTeam') }}</strong>: {{ t('snippetsPage.help.scopeTeam') }}</li>
      <li><strong>{{ t('snippets.scopePersonal') }}</strong>: {{ t('snippetsPage.help.scopePersonal') }}</li>
    </ul>
    <h3>{{ t('snippetsPage.help.examplesTitle') }}</h3>
    <dl>
      <template
        v-for="example in examples"
        :key="example.title"
      >
        <dt>{{ example.title }}</dt>
        <dd><code>{{ example.cmd }}</code>{{ example.desc }}</dd>
      </template>
    </dl>
  </div>
</template>

<style scoped>
.snippet-help { color: var(--na-text-muted); font-size: 14px; line-height: 1.6; }
.snippet-help p, .snippet-help dl, .snippet-help dd { margin: 0; }
.snippet-help h3 { margin: 20px 0 6px; color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.snippet-help ol { margin: 0; padding-left: 20px; list-style: decimal; }
.snippet-help ul { margin: 0; padding-left: 20px; list-style: disc; }
.snippet-help strong, .snippet-help dt { color: var(--na-text); font-weight: 500; }
.snippet-help dt { margin-top: 10px; }
.snippet-help code { display: block; color: var(--na-text); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
