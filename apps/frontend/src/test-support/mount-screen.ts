import { createRenderer, createSSRApp, defineComponent, h, nextTick, ssrContextKey, type Component, type VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'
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

/** Stands in for Naive UI: every slot is drawn, so templates run in full. */
export function naiveStubs(names: string[], feedback: { message: object; dialog: object }): Record<string, unknown> {
  const stub = (name: string): Component => defineComponent({ name, inheritAttrs: false, setup: (_, { attrs, slots }) => () => h('div', { title: attrs.title }, Object.values(slots).map((slot) => slot?.({}))) })
  return { ...Object.fromEntries(names.map((name) => [name, stub(name)])), useMessage: () => feedback.message, useDialog: () => feedback.dialog }
}
