import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inspectLayout } from './layout-checks.cjs'

function element(tagName, left, top, width, height, options = {}) {
  return {
    tagName, clientWidth: width, scrollWidth: width, className: '', innerText: '',
    getAttribute: () => null, checkVisibility: () => true, closest: () => null,
    querySelector: () => null, contains: () => false,
    getBoundingClientRect: () => ({ left, top, right: left + width, bottom: top + height, width, height }),
    ...options,
  }
}

function inspect(t, { controls = [], labels = [], title, header, width = 1100 }) {
  const root = element('HTML', 0, 0, width, 800)
  const doc = {
    documentElement: root,
    querySelector: selector => ({ h1: title, '.na-page-header': header })[selector],
    querySelectorAll: selector => selector.startsWith('button') ? controls : labels,
  }
  const style = node => ({
    overflowX: 'visible', overflowY: 'visible', paddingLeft: '0px', paddingTop: '0px',
    paddingBottom: '0px', paddingRight: '0px', ...node.style,
  })
  for (const [key, value] of Object.entries({ document: doc, innerWidth: width, getComputedStyle: style })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : Reflect.deleteProperty(globalThis, key))
  }
  return inspectLayout()
}

test('detects clipping, horizontal page overflow and truncated button labels', t => {
  const panel = element('MAIN', 0, 0, 300, 120, { scrollWidth: 320, style: { overflowX: 'hidden' } })
  const title = element('H1', 10, 15, 80, 20, { parentElement: panel })
  const button = element('BUTTON', -4, 40, 80, 20, { parentElement: panel, scrollWidth: 100, innerText: 'Save', className: 'primary' })
  const label = element('SPAN', 0, 40, 80, 20, { innerText: 'Save', closest: () => button })
  const result = inspect(t, { title, controls: [button], labels: [label] })
  assert.deepEqual(result.place, { left: 10, top: 15 })
  assert.deepEqual(result.problems, [
    'rolagem lateral de 20px em main', 'fora da tela: button.primary "Save" (-4 a 76)',
    'cortado: button.primary "Save" por main', 'texto cortado: button.primary "Save"',
  ])
})

test('ignores local table scrolling, hidden controls and reserved card padding', t => {
  const table = element('DIV', 0, 0, 80, 60, { scrollWidth: 500, style: { overflowX: 'auto' } })
  const card = element('DIV', 5, 0, 100, 30, { style: { paddingRight: '30px' } })
  const menu = element('BUTTON', 80, 0, 20, 20)
  const controls = [card, menu, element('INPUT', 1200, 0, 40, 10, { parentElement: table }),
    element('BUTTON', -100, 0, 1, 8), element('SELECT', -30, 0, 10, 10, { checkVisibility: () => false })]
  assert.deepEqual(inspect(t, { controls }), { problems: [], place: undefined, frame: null })
})

test('reports unrelated overlaps but excludes shared labels and clipped areas', t => {
  const panel = element('MAIN', 0, 0, 160, 30, { style: { overflowY: 'auto' } })
  const group = {}
  const a = element('INPUT', 0, 20, 20, 30, { parentElement: panel, closest: () => group })
  const b = element('BUTTON', 0, 20, 20, 30, { parentElement: panel, closest: () => group })
  const c = element('SELECT', 0, 30, 20, 20)
  const d = element('A', 8, 35, 50, 30, { getAttribute: key => key === 'aria-label' ? 'Edit' : null })
  assert.deepEqual(inspect(t, { controls: [a, b, c, d] }).problems, ['sobrepostos: select e a "Edit"'])
})

test('measures header margins relative to the scrolling panel and detects wrapped actions', t => {
  const panel = element('MAIN', 12, 0, 1050, 600, { style: { overflowY: 'scroll' } })
  const title = element('H1', 32, 10, 240, 20)
  const actions = element('DIV', 40, 32, 120, 18)
  const header = element('DIV', 32, 10, 1010, 55, {
    parentElement: panel, querySelector: selector => selector.endsWith('text') ? title : actions,
  })
  const result = inspect(t, { title, header })
  assert.deepEqual(result.frame, { left: 20, right: 20 })
  assert.deepEqual(result.problems, ['ações do cabeçalho não encostam na margem direita', 'ações do cabeçalho caíram para a linha de baixo'])
})
