<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/** Content of the "?" on the Tunnels screen. */
const i18n = useI18n()
const { t } = i18n
const examples = computed<Array<{ title: string; local: number; host: string; remote: number; desc: string }>>(() => i18n.tm('forwardingsPage.help.examples'))
</script>

<template>
  <div class="tunnel-help">
    <p>{{ t('forwardingsPage.help.desc') }}</p>
    <h3>{{ t('forwardingsPage.help.flowTitle') }}</h3>
    <ol>
      <li>{{ t('forwardingsPage.help.flowClient') }}</li>
      <li>{{ t('tunnelFlow.server') }} <code>127.0.0.1:{{ t('forwardingsPage.help.examplePort') }}</code></li>
      <li>{{ t('forwardingsPage.help.flowTarget') }}</li>
    </ol>
    <p>{{ t('forwardingsPage.help.flowNote') }}</p>
    <h3>{{ t('forwardingsPage.help.examplesTitle') }}</h3>
    <dl>
      <template
        v-for="example in examples"
        :key="example.title"
      >
        <dt>{{ example.title }}</dt>
        <dd><code>127.0.0.1:{{ example.local }} → {{ example.host }}:{{ example.remote }}</code>{{ example.desc }}</dd>
      </template>
    </dl>
    <h3>{{ t('forwardingsPage.help.autoStartTitle') }}</h3>
    <p>{{ t('forwardingsPage.help.autoStartDesc') }}</p>
  </div>
</template>

<style scoped>
.tunnel-help { color: var(--na-text-muted); font-size: 14px; line-height: 1.6; }
.tunnel-help p { margin: 0; }
.tunnel-help h3 { margin: 20px 0 6px; color: var(--na-text-strong); font-size: 14px; font-weight: 600; }
.tunnel-help ol { margin: 0 0 8px; padding-left: 20px; list-style: decimal; }
.tunnel-help dl { margin: 0; }
.tunnel-help dt { margin-top: 10px; color: var(--na-text); font-weight: 500; }
.tunnel-help dd { margin: 0; }
.tunnel-help code { display: inline-block; color: var(--na-text); font-size: 12px; }
.tunnel-help dd code { display: block; }
</style>
