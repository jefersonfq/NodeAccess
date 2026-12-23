import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { expect, it, vi } from 'vitest'
import Queue from './SftpUploadQueue.vue'

const rows = vi.hoisted(() => [] as Record<string, unknown>[])
vi.mock('@/services/sftp-upload-queue', () => ({
  SftpUploadQueue: class { items = rows },
}))
vi.mock('naive-ui', () => {
  const element = defineComponent({ setup: (_, { slots }) => () => h('span', slots.default?.()) })
  return { NText: element, NButton: element, NProgress: element, NInput: element, useMessage: () => ({}) }
})

async function render(state: string, props: object = {}) {
  rows.splice(0, rows.length, { state, name: 'notes.txt', key: 'item', size: 100, ...props })
  return renderToString(createSSRApp(Queue, { hostId: 10, scope: 'test' }))
}

it('offers file reselection after reload and only resumes when a file exists', async () => {
  const restored = await render('reselect')
  expect(restored).toContain('Reselecionar arquivo')
  expect(restored).not.toContain('Retomar')
  expect(await render('paused', { file: {} })).toContain('Retomar')
  expect(await render('conflict')).toContain('Manter ambos')
})

it('keeps the reservation and the error visible while cleanup is pending', async () => {
  for (const cleanupStatus of ['pending', 'unknown']) {
    const html = await render('error', { operation: { cleanupStatus }, error: 'Falha de rede', file: {} })
    expect(html).toContain('Limpeza do temporário pendente')
    expect(html).toContain('Falha de rede')
    expect(html).toContain('Consultar estado')
    expect(html).not.toContain('Remover da fila')
  }
  expect(await render('done', { operation: { cleanupStatus: 'removed' } })).toContain('Remover da fila')
  expect(await render('cancelled', { file: {} })).toContain('Repetir como novo envio')
})

it('distinguishes pending requests from completion', async () => {
  expect(await render('running', { pause: true })).toContain('Pausa solicitada')
  expect(await render('running', { cancel: true })).toContain('Cancelamento solicitado')
  expect(await render('queued', { size: 0 })).toContain('Pausar')
})
