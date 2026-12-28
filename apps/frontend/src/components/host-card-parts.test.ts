import { createSSRApp, defineComponent, h, type Component, type ComponentInternalInstance, type Slots } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import messages from '@/locales/pt-BR.json'
import { hiddenHostCardFields } from '@/services/host-view-preferences.service'
import { brandAccentOverrides } from '@/theme/brand-accent'
import HostAccessIndicator from './HostAccessIndicator.vue'
import HostAgentOffline from './HostAgentOffline.vue'
import HostPresencePill from './HostPresencePill.vue'
import HostsViewOptions from './HostsViewOptions.vue'
import TerminalPresenceCount from './TerminalPresenceCount.vue'

// Vue compiles each slot twice: as virtual nodes and as a string for server rendering. Both must agree.
const slotMode = vi.hoisted(() => ({ value: 'nodes' }))
vi.mock('naive-ui', async () => {
  const { ssrRenderSlot } = await import('vue/server-renderer')
  const nodes = defineComponent({ inheritAttrs: false, setup: (_, { slots, attrs }) => () => h('div', { 'data-checked': String(attrs.checked) }, [slots.trigger?.(), slots.default?.()]) })
  const text = defineComponent({
    inheritAttrs: false,
    ssrRender(ctx: { $slots: Slots; $attrs: Record<string, unknown> }, push: (value: string) => void, parent: ComponentInternalInstance) {
      push(`<div data-checked="${String(ctx.$attrs.checked)}">`)
      ssrRenderSlot(ctx.$slots, 'trigger', {}, null, push, parent)
      ssrRenderSlot(ctx.$slots, 'default', {}, null, push, parent)
      push('</div>')
    },
  })
  const element = defineComponent({ inheritAttrs: false, setup: (_, { slots, attrs }) => () => h(slotMode.value === 'nodes' ? nodes : text, attrs, slots) })
  return { NTooltip: element, NPopover: element, NButton: element, NCheckbox: element, NText: element }
})
vi.mock('./UserAvatar.vue', () => ({ default: { render: () => h('i') } }))

function render(component: Component, props: Record<string, unknown>): Promise<string> {
  const i18n = createI18n({ legacy: false, locale: 'pt-BR', messages: { 'pt-BR': messages } })
  return renderToString(createSSRApp(component, props).use(i18n))
}

afterEach(() => { hiddenHostCardFields.value = [] })

describe.each(['nodes', 'string'])('host card parts rendered as %s', (mode) => {
  beforeEach(() => { slotMode.value = mode })

  it('draws a distinct icon for each authentication type and for the route', async () => {
    const icons = await Promise.all([{ auth: 'password' }, { auth: 'pem' }, { auth: 'pem_password' }, { mode: 'direct' }, { mode: 'agent_tenant' }]
      .map((props) => render(HostAccessIndicator, { label: 'Detalhe', ...props })))
    expect(new Set(icons).size).toBe(5)
    expect(icons.every((html) => html.includes('aria-label="Detalhe"'))).toBe(true)
  })

  it('warns only when the agent blocks the connection', async () => {
    const status = { label: 'Agente offline', tooltip: 'Reconecte o agente' }
    const warning = await render(HostAgentOffline, { status: { type: 'warning', ...status } })
    expect(warning).toContain('Agente offline')
    expect(warning).toContain('Reconecte o agente')
    expect(await render(HostAgentOffline, { status: { type: 'success', ...status } })).not.toContain('Agente offline')
    expect(await render(HostAgentOffline, { status: null })).not.toContain('data-host-agent-offline')
  })

  it('counts people instead of sessions and lists each person once', async () => {
    const user = (id: number, name: string) => ({ id, name, email: `${name}@example.test`, avatarUrl: null, avatarVersion: null })
    const sessions = [{ id: 1, user: user(1, 'alice') }, { id: 2, user: user(1, 'alice') }, { id: 3, user: user(2, 'bob') }]
    const html = await render(HostPresencePill, { presence: { activeSessions: 3, uniqueUsers: 2, sessions } })
    expect(html).toContain('2 pessoas conectadas')
    expect(html.match(/alice@example\.test/g)).toHaveLength(1)
    expect(html).toContain('bob@example.test')
  })

  it('shows the terminal counter only when somebody else is connected', async () => {
    expect(await render(TerminalPresenceCount, { count: 2 })).toContain('>2<')
    expect(await render(TerminalPresenceCount, { count: 0 })).not.toContain('span')
  })

  it('offers only the options that apply and never the offline warning', async () => {
    hiddenHostCardFields.value = ['tags']
    const all = await render(HostsViewOptions, { canBulk: true, bulkMode: false, cards: true })
    expect(all).toContain('Ações em massa')
    expect(all.match(/data-checked="false"/g)).toHaveLength(1)
    expect(all).toContain('O aviso de agente offline aparece sempre')
    const list = await render(HostsViewOptions, { canBulk: true, bulkMode: true, cards: false })
    expect(list).toContain('Sair da seleção')
    expect(list).not.toContain('Mostrar no cartão')
    expect(await render(HostsViewOptions, { canBulk: false, bulkMode: false, cards: true })).not.toContain('Ações em massa')
    expect(await render(HostsViewOptions, { canBulk: false, bulkMode: false, cards: false })).not.toContain('Mais')
  })

  it('keeps filled buttons blue in both themes and lightens text in the dark one', () => {
    const [light, dark] = [brandAccentOverrides(false), brandAccentOverrides(true)]
    expect(light.Button?.colorPrimary).toBe(dark.Button?.colorPrimary)
    expect(light.common?.primaryColor).not.toBe(dark.common?.primaryColor)
  })
})
