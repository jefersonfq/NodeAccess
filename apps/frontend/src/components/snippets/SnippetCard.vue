<script setup lang="ts">
import { computed } from 'vue'
import { NButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import {
  deserializeSnippetCommand,
  snippetPreview,
  getSnippetSecretAliases,
  type Snippet,
} from '@/services/snippet.service'

import RowMenu from '@/components/ui/RowMenu.vue'
import type { RowAction } from '@/components/ui/row-menu'
import type { SnippetCardMeta } from './snippet-card-meta'

const props = defineProps<{
  favorite?: boolean
  snippet: Snippet
  owner: boolean
  showGroup?: boolean
  meta?: SnippetCardMeta
}>()

const emit = defineEmits<{
  favorite: []
  copy: [snippet: Snippet]
  duplicate: [snippet: Snippet]
  edit: [snippet: Snippet]
  remove: [snippet: Snippet]
}>()

const { t } = useI18n()

const parsed = computed(() => deserializeSnippetCommand(props.snippet.command))
const kind = computed(() => props.meta?.kind ?? parsed.value.kind)
const secretAliases = computed(() => props.meta?.secretAliases ?? getSnippetSecretAliases(props.snippet))

const preview = computed(() => {
  if (props.meta) return props.meta.preview
  return snippetPreview(parsed.value, type => t('snippets.macro.' + type))
})

const stepCount = computed(() =>
  props.meta?.stepCount
  ?? (parsed.value.kind === 'SEQUENCE'
      ? parsed.value.steps.length
      : parsed.value.kind === 'EXPECT_SEND'
        ? parsed.value.expectSteps.length
        : parsed.value.actions?.length ?? 1),
)

const kindLabel = computed(() =>
  kind.value === 'MACRO' ? t('snippets.kind.macro') : kind.value === 'SEQUENCE'
    ? t('snippets.kind.sequence')
    : kind.value === 'EXPECT_SEND'
      ? t('snippets.kind.expectSend')
      : t('snippets.kind.command'),
)

const details = computed(() => [
  props.snippet.scope === 'TEAM' ? t('snippets.scopeTeam') : t('snippets.scopePersonal'),
  ...(props.showGroup && props.snippet.group ? [props.snippet.group.name] : []),
  ...(kind.value === 'COMMAND' ? [] : [`${kindLabel.value}, ${t('snippetsPage.steps', { count: stepCount.value }, stepCount.value)}`]),
  t('snippetsPage.createdBy', { name: props.snippet.createdBy.name }),
].join(' · '))
const actions = computed<RowAction[]>(() => [
  { key: 'duplicate', label: t('snippetsPage.duplicate') },
  ...(props.owner ? [{ key: 'edit', label: t('common.edit') }, { key: 'remove', label: t('common.delete'), danger: true }] : []),
])
function selectAction(key: string): void {
  if (key === 'duplicate') emit('duplicate', props.snippet)
  else if (key === 'edit' && props.owner) emit('edit', props.snippet)
  else if (key === 'remove' && props.owner) emit('remove', props.snippet)
}
</script>

<template>
  <article class="snippet-card">
    <div class="snippet-card__body">
      <h2 class="snippet-card__name">
        {{ snippet.name }}
      </h2>
      <p
        v-if="snippet.description"
        class="snippet-card__description"
      >
        {{ snippet.description }}
      </p>
      <pre class="snippet-card__preview">{{ preview }}</pre>
      <p class="snippet-card__details">
        {{ details }}<span
          v-if="secretAliases.length > 0"
          :title="t('snippets.usesSecretAliases', { aliases: secretAliases.join(', ') })"
        > · {{ t('snippets.usesSecret') }}</span>
      </p>
    </div>

    <div class="snippet-card__actions">
      <NButton
        size="small"
        quaternary
        :class="{ 'snippet-card__favorite': favorite }"
        :title="t('snippets.macro.favorite')"
        :aria-label="t('snippets.macro.favorite')"
        :aria-pressed="!!favorite"
        @click="emit('favorite')"
      >
        {{ favorite ? '★' : '☆' }}
      </NButton>
      <NButton
        size="small"
        @click="emit('copy', snippet)"
      >
        {{ t(kind === 'COMMAND' || kind === 'SEQUENCE' ? 'snippetsPage.copyCommand' : 'snippets.macro.copyMacro') }}
      </NButton>
      <RowMenu
        :name="snippet.name"
        :actions="actions"
        @select="selectAction"
      />
    </div>
  </article>
</template>

<style scoped>
.snippet-card { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: start; padding: 14px 16px; border-top: 1px solid var(--na-border); }
.snippet-card:first-child { border-top: 0; }
.snippet-card__body { min-width: 0; }
.snippet-card__name { margin: 0; color: var(--na-text-strong); font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.snippet-card__description { margin: 2px 0 0; color: var(--na-text-muted); font-size: 13px; }
.snippet-card__preview { max-height: 7.5em; margin: 8px 0; overflow: auto; color: var(--na-text); font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
.snippet-card__details { margin: 0; color: var(--na-text-subtle); font-size: 12px; }
.snippet-card__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; }
.snippet-card__favorite { color: var(--na-accent); }
@media (max-width: 720px) {
  .snippet-card { grid-template-columns: 1fr; }
  .snippet-card__actions { justify-content: flex-start; }
}
</style>
