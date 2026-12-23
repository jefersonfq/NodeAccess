import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createI18n } from 'vue-i18n'
import pt from '@/locales/pt-BR.json'
import TerminalPresencePanel from './TerminalPresencePanel.vue'
import type { PresencePerson } from '@/composables/useTerminalPresence'

const buttons = vi.hoisted(() => ({ click: undefined as (() => void) | undefined }))
vi.mock('naive-ui', async () => {
  const { defineComponent, h } = await import('vue')
  return { NButton: defineComponent({ inheritAttrs: false, setup: (_, { attrs, slots }) => {
    buttons.click = attrs.onClick as () => void
    return () => h('button', slots.default?.())
  } }) }
})
vi.mock('@/components/UserAvatar.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ setup: () => () => h('span', { 'aria-hidden': 'true' }) }) }
})

const now = Date.parse('2026-12-03T18:00:00Z')
function person(id: number, starts: string[]): PresencePerson {
  return {
    user: { id, name: id === 1 ? 'Operador' : 'Ana <script>', email: 'example@example.test', avatarUrl: null, avatarVersion: null },
    sessions: starts.map((startedAt, index) => ({
      id: id * 10 + index, user: { id, name: 'Demo', email: 'example@example.test', avatarUrl: null, avatarVersion: null },
      startedAt, lastSeenAt: startedAt, durationSeconds: 0, connectionMethod: 'direct', accessType: 'authenticated',
      clientIp: null, agentRemoteIp: null, agentNameSnapshot: null,
    })),
  }
}
async function render(props: Record<string, unknown> = {}) {
  const app = createSSRApp(TerminalPresencePanel as Component, {
    people: [], userId: 1, now, loading: false, unavailable: false, ...props,
  })
  app.use(createI18n({ legacy: false, locale: 'pt-BR', messages: { 'pt-BR': pt } }))
  return renderToString(app)
}
beforeEach(() => { buttons.click = undefined })

describe('terminal presence panel states', () => {
  it('distinguishes loading, empty and unavailable rather than claiming everyone left', async () => {
    const loading = await render({ loading: true })
    expect(loading).toContain('Carregando conectados')
    expect(loading).not.toContain('Nenhuma conexão ativa')
    const empty = await render()
    expect(empty).toContain('Nenhuma conexão ativa informada')
    const error = await render({ unavailable: true, loading: true })
    expect(error).toContain('Não foi possível atualizar a presença')
    expect(error).not.toContain('Carregando conectados')
    expect(error).not.toContain('Nenhuma conexão ativa')
  })
  it('exposes an explicit retry without creating a terminal action', async () => {
    const retry = vi.fn()
    const html = await render({ unavailable: true, onRetry: retry })
    expect(html).toContain('Tentar novamente')
    expect(retry).not.toHaveBeenCalled()
    expect(buttons.click).toBeTypeOf('function')
    buttons.click!()
    expect(retry).toHaveBeenCalledOnce()
  })
  it('labels the current user, groups session timestamps and escapes user supplied names', async () => {
    const html = await render({ people: [
      person(1, ['2026-12-03T17:48:00Z']),
      person(2, ['2026-12-03T16:55:00Z', '2026-12-03T18:00:00Z']),
    ] })
    expect(html).toContain('Você')
    expect(html).toContain('data-terminal-presence-user="2"')
    expect(html).toContain('data-terminal-presence-session="20"')
    expect(html).toContain('data-terminal-presence-session="21"')
    expect(html).toContain('<details')
    expect(html).toContain('Ver horários das sessões')
    expect(html).toContain('Ana &lt;script&gt;')
    expect(html).not.toContain('Ana <script>')
    expect(html).toContain('há 12 min')
    expect(html).toContain('há 1 h 5 min')
    expect(html).toContain('agora')
  })
  it.each([
    ['2026-12-03T18:00:00Z', 'agora'],
    ['2026-12-03T19:00:00Z', 'agora'],
    ['2026-12-03T17:59:00Z', 'há 1 min'],
    ['2026-12-03T16:55:00Z', 'há 1 h 5 min'],
    ['invalid-date', 'Desde —'],
  ])('shows a safe elapsed/start label for %s', async (startedAt, expected) => {
    const html = await render({ people: [person(2, [startedAt])] })
    expect(html).toContain(expected)
    expect(html).not.toContain('NaN')
    expect(html).not.toContain('Invalid Date')
    expect(html).not.toContain('Você')
  })
})
