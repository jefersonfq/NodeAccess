import { createRenderer, createSSRApp, defineComponent, h, isVNode, nextTick, ssrContextKey, type Component, type VNode } from 'vue'
import { renderToString, ssrRenderAttrs, ssrRenderSlot } from 'vue/server-renderer'
import { createI18n } from 'vue-i18n'
import messages from '@/locales/pt-BR.json'

/** Mounts a screen without a browser: `state` drives its logic, `html()` renders its template with that state. Tests only. */
interface Node { parent: Node | null; children: Node[] }
const node = (): Node => ({ parent: null, children: [] })
const RouterLink = defineComponent({ props: ['to'], setup: (props, { slots }) => (): VNode => h('a', { href: String(props.to) }, slots.default?.()) })
const i18n = createI18n({ legacy: false, locale: 'pt-BR', messages: { 'pt-BR': messages }, datetimeFormats: { 'pt-BR': { short: { dateStyle: 'short', timeStyle: 'short' } } } })

export interface MountedScreen<S> { state: S; html(): Promise<string>; unmount(): void }

export function mountScreen<S>(component: Component): MountedScreen<S> {
  const renderer = createRenderer<Node, Node>({
    createElement: node, createText: node, createComment: node, setText: () => {}, setElementText: () => {}, patchProp: () => {},
    parentNode: (n) => n.parent, nextSibling: () => null, insert: (n, p) => { n.parent = p; p.children.push(n) },
    remove: (n) => { if (n.parent) n.parent.children = n.parent.children.filter((child) => child !== n) },
  })
  const app = renderer.createApp(component)
  app.use(i18n)
  app.provide(ssrContextKey, { modules: new Set() })
  const vm = app.mount(node())
  const state = (vm.$ as unknown as { setupState: S }).setupState
  const html = (): Promise<string> => {
    drawn = []
    const ssr = createSSRApp({ ...component, setup: () => state })
    ssr.use(i18n)
    ssr.component('RouterLink', RouterLink)
    return renderToString(ssr)
  }
  return { state, html, unmount: () => app.unmount() }
}

export async function flushScreen(): Promise<void> { for (let i = 0; i < 15; i++) { await Promise.resolve(); await nextTick() } }

export function renderPiece(component: Component, props = {}, slots = {}): Promise<string> {
  const app = createSSRApp({ render: () => h(component, props, slots) })
  app.use(i18n)
  app.component('RouterLink', RouterLink)
  return renderToString(app)
}

interface Drawn { name: string; props: Record<string, unknown>; text: string }
let drawn: Drawn[] = []

/** Controls of the last `html()`: finds one by its text, label or placeholder, to press or type as a person would. */
export function control(name: string, label: string): { press(): void; type(value: unknown, field?: string): void } {
  const found = drawn.filter((item) => item.name === name && [item.text, item.props.title, item.props.placeholder, item.props['aria-label'], item.props['data-testid']].some((text) => typeof text === 'string' && text.includes(label)))
  if (!found.length) throw new Error(`${name} "${label}" is not on the screen`)
  const run = (event: string, value?: unknown): void => { (found[0].props[event] as (value?: unknown) => void)(value) }
  return { press: (): void => { run('onClick') }, type: (value, field = 'value'): void => { run(`onUpdate:${field}`, value) } }
}

/** Text a person reads in a piece of the screen. */
function textOf(value: unknown): string {
  if (Array.isArray(value)) return value.map(textOf).join('')
  if (isVNode(value)) return textOf(value.children)
  return typeof value === 'string' ? value : ''
}

/** Stands in for Naive UI: every slot is drawn, so templates run in full, and each control is kept for `control()`. */
export function naiveStubs(names: string[], feedback: { message: object; dialog: object }): Record<string, unknown> {
  type Slots = Record<string, (props: object) => unknown>
  const stub = (name: string): Component => ({
    name, inheritAttrs: false,
    ssrRender({ $slots, $attrs }: { $slots: Slots; $attrs: Record<string, unknown> }, push: (item: string) => void, parent: never): void {
      const slots = Object.keys($slots)
      drawn.push({ name, props: $attrs, text: slots.map((slot) => textOf($slots[slot]({}))).join('').trim() })
      push(`<div${ssrRenderAttrs({ title: $attrs.title })}>`)
      for (const slot of slots) ssrRenderSlot($slots, slot, {}, null, push as never, parent)
      push('</div>')
    },
  })
  return { ...Object.fromEntries(names.map((name) => [name, stub(name)])), useMessage: () => feedback.message, useDialog: () => feedback.dialog }
}
