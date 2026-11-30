import { describe, expect, it, vi } from 'vitest'
import { createRenderer, createSSRApp, defineComponent, h, ssrContextKey, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import HostRdpUserField from './HostRdpUserField.vue'
import { graphicalHostUser } from '../services/host-credentials'

const rendered = new Map<string, Record<string, unknown>>()
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('naive-ui', () => Object.fromEntries(['NFormItem', 'NInput'].map(name => [name,
  defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => () => {
    rendered.set(name, { ...attrs })
    return h('div', { 'data-component': name }, [slots.default?.(), slots.feedback?.()])
  } })])))

interface Node { parent: Node | null; children: Node[] }
const node = (): Node => ({ parent: null, children: [] })
const renderer = createRenderer<Node, Node>({
  createElement: node, createText: node, createComment: node, setText: () => {}, setElementText: () => {},
  parentNode: n => n.parent, nextSibling: () => null, insert: (n, p) => { n.parent = p; p.children.push(n) }, remove: () => {}, patchProp: () => {},
})

describe('NA-0210 HostRdpUserField', () => {
  it('renders an accessible optional RDP user field with its hint', async () => {
    const html = await renderToString(createSSRApp(HostRdpUserField as Component, { modelValue: 'operador' }))
    const item = rendered.get('NFormItem')!, input = rendered.get('NInput')!
    expect(item.label).toBe('hosts.form.rdpUser')
    expect(input.value).toBe('operador')
    expect(input.placeholder).toBe('hosts.form.rdpUserPlaceholder')
    expect(input['input-props'] ?? input.inputProps).toMatchObject({ id: 'host-form-rdp-user', 'aria-describedby': 'host-form-rdp-user-hint' })
    expect(html).toContain('id="host-form-rdp-user-hint"')
    expect(html).toContain('hosts.form.rdpUserHint')
  })

  it('emits the new value and an input event so the host test result resets', () => {
    const emitted: Array<[string, unknown]> = []
    const app = renderer.createApp({ ...(HostRdpUserField as Component), render: () => null }, {
      modelValue: '',
      'onUpdate:modelValue': (value: string) => emitted.push(['update:modelValue', value]),
      onInput: () => emitted.push(['input', undefined]),
    })
    app.provide(ssrContextKey, { modules: new Set() })
    const vm = app.mount(node())
    const { update } = (vm.$ as unknown as { setupState: { update: (value: string) => void } }).setupState
    update('novo')
    expect(emitted).toEqual([['update:modelValue', 'novo'], ['input', undefined]])
  })
})

describe('NA-0210 graphicalHostUser', () => {
  it('keeps a trimmed user only for RDP', () => {
    expect(graphicalHostUser('rdp', '  admin  ')).toBe('admin')
    expect(graphicalHostUser('rdp', undefined)).toBe('')
    expect(graphicalHostUser('vnc', 'admin')).toBe('')
  })
})
