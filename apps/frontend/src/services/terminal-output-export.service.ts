// Exporta a saída do terminal apenas no navegador: nada é enviado ao backend.

export type TerminalOutputSaveResult = 'saved' | 'downloaded' | 'cancelled'

interface WritableFile { write(data: Blob): Promise<void>; close(): Promise<void> }
interface SaveFileHandle { createWritable(): Promise<WritableFile> }
type SaveFilePicker = (options: {
  suggestedName: string
  types: Array<{ description: string; accept: Record<string, string[]> }>
}) => Promise<SaveFileHandle>

const pad = (value: number): string => String(value).padStart(2, '0')

export function terminalOutputFilename(hostName: string, now = new Date()): string {
  const normalized = hostName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.-]+/g, '-')
  const start = normalized.search(/\w/)
  let end = normalized.length
  while (end > 0 && (normalized[end - 1] === '-' || normalized[end - 1] === '.')) end--
  const safeHost = start < 0 ? 'sessao' : normalized.slice(start, Math.min(end, start + 60))
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `nodeaccess-${safeHost}-${stamp}.txt`
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // Revogar cedo demais pode cancelar o download no Chromium (mesmo prazo do SFTP).
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * Abre a janela "Salvar como" quando o navegador oferece File System Access;
 * caso contrário, usa o download padrão. Cancelar a janela não gera download.
 */
export async function saveTerminalOutput(text: string, filename: string): Promise<TerminalOutputSaveResult> {
  const content = text.endsWith('\n') ? text : `${text}\n`
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const picker = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker
  if (typeof picker === 'function') {
    try {
      const handle = await picker.call(window, {
        suggestedName: filename,
        types: [{ description: 'Texto', accept: { 'text/plain': ['.txt'] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return 'saved'
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return 'cancelled'
      // Sem ativação do usuário ou API bloqueada: cai para o download padrão.
    }
  }
  downloadBlob(blob, filename)
  return 'downloaded'
}
