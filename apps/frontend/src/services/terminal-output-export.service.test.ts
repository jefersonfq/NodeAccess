import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveTerminalOutput, terminalOutputFilename } from './terminal-output-export.service'

interface FakeAnchor { href: string; download: string; rel: string; style: Record<string, string>; click: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> }
let anchors: FakeAnchor[]
let fakeWindow: Record<string, unknown>
const createObjectURL = vi.fn(() => 'blob:local')
const revokeObjectURL = vi.fn()

beforeEach(() => {
  anchors = []
  fakeWindow = { setTimeout: (fn: () => void) => { fn(); return 0 } }
  vi.stubGlobal('window', fakeWindow)
  vi.stubGlobal('document', {
    createElement: () => {
      const anchor: FakeAnchor = { href: '', download: '', rel: '', style: {}, click: vi.fn(), remove: vi.fn() }
      anchors.push(anchor)
      return anchor
    },
    body: { appendChild: vi.fn() },
  })
  vi.stubGlobal('URL', Object.assign(Object.create(URL), { createObjectURL, revokeObjectURL }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('terminal output export', () => {
  it('builds a safe, dated filename', () => {
    const date = new Date(2026, 11, 18, 9, 5, 7)
    expect(terminalOutputFilename('srv-app 01/produção', date)).toBe('nodeaccess-srv-app-01-producao-20261218-090507.txt')
    expect(terminalOutputFilename('..-proxy' + '.-'.repeat(50000), date)).toBe('nodeaccess-proxy-20261218-090507.txt')
    expect(terminalOutputFilename('._srv-.', date)).toBe('nodeaccess-_srv-20261218-090507.txt')
    expect(terminalOutputFilename('***', date)).toBe('nodeaccess-sessao-20261218-090507.txt')
    expect(terminalOutputFilename('a'.repeat(200), date)).toBe(`nodeaccess-${'a'.repeat(60)}-20261218-090507.txt`)
  })

  it('uses the save dialog when available and writes the text', async () => {
    const write = vi.fn((_blob: Blob) => Promise.resolve()), close = vi.fn(() => Promise.resolve())
    const picker = vi.fn(() => Promise.resolve({ createWritable: () => Promise.resolve({ write, close }) }))
    fakeWindow.showSaveFilePicker = picker
    await expect(saveTerminalOutput('linha 1', 'f.txt')).resolves.toBe('saved')
    expect(picker).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: 'f.txt' }))
    expect(await write.mock.calls[0][0].text()).toBe('linha 1\n')
    expect(close).toHaveBeenCalledOnce()
    expect(anchors).toHaveLength(0)
  })

  it('does not download when the user cancels the dialog', async () => {
    fakeWindow.showSaveFilePicker = vi.fn(() => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })))
    await expect(saveTerminalOutput('x', 'f.txt')).resolves.toBe('cancelled')
    expect(anchors).toHaveLength(0)
  })

  it('falls back to a local download when the dialog is blocked or missing', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    fakeWindow.showSaveFilePicker = vi.fn(() => Promise.reject(Object.assign(new Error('x'), { name: 'SecurityError' })))
    await expect(saveTerminalOutput('x', 'saida.txt')).resolves.toBe('downloaded')
    delete fakeWindow.showSaveFilePicker
    await expect(saveTerminalOutput('y', 'outra.txt')).resolves.toBe('downloaded')
    expect(anchors.map(anchor => anchor.download)).toEqual(['saida.txt', 'outra.txt'])
    expect(anchors.every(anchor => anchor.click.mock.calls.length === 1 && anchor.remove.mock.calls.length === 1)).toBe(true)
    expect(revokeObjectURL).toHaveBeenCalledTimes(2)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
