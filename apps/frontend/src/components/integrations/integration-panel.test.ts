import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, createSSRApp, defineComponent, h, nextTick, ref, ssrContextKey, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import IntegrationPanel from './IntegrationPanel.vue'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string, values?: Record<string, string>) => `${key}:${values?.name ?? ''}` }) }))
vi.mock('naive-ui', async () => {
  const { defineComponent, h: render } = await import('vue')
  return { NCard: defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => () => render('section', attrs, slots.default?.()) }) }
})

interface PanelState { open: boolean; toggle(): void; onHeaderClick(event: unknown): void; onHeaderKeydown(event: unknown): void }

class FakeElement {
  constructor(private readonly matches: string[]) {}
  closest(selector: string): FakeElement | null {
    return selector.split(',').some((part) => this.matches.includes(part.trim())) ? this : null
  }
}

function stubLocation(search = '', hash = ''): void {
  vi.stubGlobal('window', { location: { search, hash }, getSelection: () => ({ toString: () => '' }) })
  vi.stubGlobal('Element', FakeElement)
}

interface HostNode { parent: HostNode | null; children: HostNode[] }
const node = (): HostNode => ({ parent: null, children: [] })

// Renderizador sem DOM (o projeto não usa jsdom); o contexto SSR atende ao CSS com escopo.
function mountApp(root: Component, props?: Record<string, unknown>): { $: { setupState: PanelState } } {
  const renderer = createRenderer<HostNode, HostNode>({
    createElement: node, createText: node, createComment: node, setText: () => {}, setElementText: () => {},
    patchProp: () => {}, parentNode: (n) => n.parent, nextSibling: () => null,
    insert: (n, p) => { n.parent = p; p.children.push(n) }, remove: (n) => { if (n.parent) n.parent.children = n.parent.children.filter((c) => c !== n) },
  })
  const app = renderer.createApp(root, props)
  app.provide(ssrContextKey, { modules: new Set() })
  return app.mount(node()) as unknown as { $: { setupState: PanelState } }
}

function mountState(props: Record<string, unknown>): PanelState {
  return mountApp(IntegrationPanel, props).$.setupState
}

async function render(props: Record<string, unknown>): Promise<{ html: string }> {
  const app = createSSRApp({
    setup: () => () => h(IntegrationPanel, props, { header: () => h('span', 'Header content'), default: () => h('p', 'Body content') }),
  })
  return { html: await renderToString(app) }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('IntegrationPanel', () => {
  it('starts collapsed with accessible toggle and keeps the header visible', async () => {
    stubLocation()
    const { html } = await render({ panelId: 'radius', name: 'RADIUS' })
    expect(html).toContain('Header content')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('data-integration-open="false"')
    expect(html).toContain('aria-label="admin.integrations.panel.expand:RADIUS"')
    expect(html).toMatch(/role="region"[^>]*style="display:none;"/)
  })

  it.each([['?section=radius', ''], ['', '#radius'], ['?harness=x&section=radius', '']])('opens from location %s%s', async (search, hash) => {
    stubLocation(search, hash)
    const { html } = await render({ panelId: 'radius', name: 'RADIUS' })
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('aria-label="admin.integrations.panel.collapse:RADIUS"')
    expect(html).not.toContain('display:none')
  })

  it('ignores sections addressed to another integration', async () => {
    stubLocation('?section=ldap', '#oidc')
    const { html } = await render({ panelId: 'radius', name: 'RADIUS' })
    expect(html).toContain('aria-expanded="false"')
  })

  it('opens when attention is requested initially or later', async () => {
    stubLocation()
    expect((await render({ panelId: 'radius', name: 'RADIUS', attention: true })).html).toContain('aria-expanded="true"')
    const attention = ref(false)
    let state!: PanelState
    const Host = defineComponent({ setup: () => () => h(IntegrationPanel, { panelId: 'radius', name: 'RADIUS', attention: attention.value, onVnodeMounted: (v: { component: { setupState: PanelState } | null }) => { state = v.component!.setupState } }) })
    mountApp(Host)
    expect(state.open).toBe(false)
    attention.value = true
    await nextTick(); await nextTick()
    expect(state.open).toBe(true)
  })

  it('toggles from the header but not from inner controls, and opens when the switch is used', () => {
    stubLocation()
    const state = mountState({ panelId: 'ldap', name: 'LDAP' })

    state.onHeaderClick({ target: new FakeElement([]) })
    expect(state.open).toBe(true)
    state.onHeaderClick({ target: new FakeElement([]) })
    expect(state.open).toBe(false)

    state.onHeaderClick({ target: new FakeElement(['button']) })
    expect(state.open).toBe(false)

    state.onHeaderClick({ target: new FakeElement(['.n-switch']) })
    expect(state.open).toBe(true)
    state.onHeaderClick({ target: new FakeElement(['.n-switch']) })
    expect(state.open).toBe(true)

    state.toggle()
    state.onHeaderKeydown({ key: ' ', target: new FakeElement(['[role="switch"]']) })
    expect(state.open).toBe(true)
    state.toggle()
    state.onHeaderKeydown({ key: 'a', target: new FakeElement(['[role="switch"]']) })
    expect(state.open).toBe(false)
  })
})
