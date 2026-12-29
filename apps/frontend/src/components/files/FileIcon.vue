<script setup lang="ts">
import { computed } from 'vue'
import type { SftpEntry } from '@nodeaccess/shared'

/** Line icon of a file or folder. Shape tells the kind; only folders carry the accent color. */
const props = defineProps<{ entry: Pick<SftpEntry, 'name' | 'type'> }>()

const PATHS = {
  directory: 'M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5Z',
  symlink: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  archive: 'M4 5h16v4H4ZM5.5 9v10h13V9M10 13h4',
  image: 'M4 5h16v14H4ZM4 16l4.5-4.5 4 4 2.5-2.5 5 4.5M15.5 9.5h.01',
  code: 'M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4M13.5 6l-3 12',
  text: 'M6 3.5h8l4 4v13H6ZM14 3.5v4h4M9 12h6M9 15.5h6',
}
const EXTENSIONS: Array<[keyof typeof PATHS, string[]]> = [
  ['archive', ['zip', 'tar', 'gz', 'xz', 'bz2', 'rar', '7z']],
  ['image', ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp', 'ico']],
  ['code', ['sh', 'bash', 'zsh', 'fish', 'js', 'ts', 'py', 'go', 'rs', 'java', 'c', 'cpp', 'rb', 'php', 'json', 'yaml', 'yml', 'toml', 'xml', 'conf', 'env']],
]

const kind = computed<keyof typeof PATHS>(() => {
  if (props.entry.type === 'directory' || props.entry.type === 'symlink') return props.entry.type
  const extension = props.entry.name.split('.').pop()?.toLowerCase() ?? ''
  return EXTENSIONS.find(([, list]) => list.includes(extension))?.[0] ?? 'text'
})
</script>

<template>
  <svg
    class="file-icon"
    :data-file-kind="kind"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="PATHS[kind]" />
  </svg>
</template>

<style scoped>
.file-icon { flex: none; color: var(--na-text-subtle); }
.file-icon[data-file-kind='directory'] { color: var(--na-accent); }
</style>
