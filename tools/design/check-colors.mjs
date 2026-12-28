#!/usr/bin/env node
// Visual standard guard: a screen may not gain fixed colors. They belong in apps/frontend/src/theme/design-tokens.ts.
// The baseline holds what already existed per file; it only goes down (--update refuses to raise it).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const SOURCE = 'apps/frontend/src'
const BASELINE = 'tools/design/colors-baseline.json'
// theme/: the source itself. Terminal themes are user-selectable palettes, not interface colors.
const IGNORED = [/^apps\/frontend\/src\/theme\//, /^apps\/frontend\/src\/terminal\//, /\.test\.ts$/, /-(NOTE-JEFF|BACKUP-UX)\.vue$/]
const COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?![\w-])|\b(?:rgb|hsl)a?\(\s*\d/gi

export function countColors(text) {
  return (text.replace(/url\(#[^)]*\)/g, '').match(COLOR) ?? []).length
}

export function compare(current, baseline) {
  return Object.entries(current)
    .filter(([file, count]) => count > (baseline[file] ?? 0))
    .map(([file, count]) => ({ file, count, allowed: baseline[file] ?? 0 }))
}

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return files(path)
    return /\.(vue|ts|css)$/.test(entry.name) ? [path] : []
  })
}

function scan(root) {
  const counts = {}
  for (const path of files(join(root, SOURCE))) {
    const name = relative(root, path).split(sep).join('/')
    if (IGNORED.some((pattern) => pattern.test(name))) continue
    const count = countColors(readFileSync(path, 'utf8'))
    if (count) counts[name] = count
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1)))
}

function main() {
  const root = process.cwd()
  const current = scan(root)
  if (process.argv.includes('--create')) {
    writeFileSync(join(root, BASELINE), `${JSON.stringify(current, null, 2)}\n`, { flag: 'wx' })
    return
  }
  const problems = compare(current, JSON.parse(readFileSync(join(root, BASELINE), 'utf8')))
  if (problems.length) {
    console.error('Cor fixa nova. Use uma variável --na-* (guia: docs/design/padrao-visual.md):')
    for (const { file, count, allowed } of problems) console.error(`- ${file}: ${count} (permitido: ${allowed})`)
    process.exitCode = 1
    return
  }
  if (process.argv.includes('--update')) writeFileSync(join(root, BASELINE), `${JSON.stringify(current, null, 2)}\n`)
  console.log(`Cores: nenhuma cor fixa nova (${Object.values(current).reduce((sum, count) => sum + count, 0)} antigas a migrar).`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
