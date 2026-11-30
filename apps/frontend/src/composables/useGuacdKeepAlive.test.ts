import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, h, nextTick, ref } from 'vue'
import { useGuacdKeepAlive } from './useGuacdKeepAlive'
import { useTransientVisibility } from './useTransientVisibility'

const renderer = createRenderer({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}), insert: () => {},
  remove: () => {}, setText: () => {}, setElementText: () => {}, parentNode: () => null,
  nextSibling: () => null, patchProp: () => {},
})

function mountComposable<T>(setup: () => T): { value: T; unmount: () => void } {
  let value!: T
  const app = renderer.createApp({ setup() { value = setup(); return () => h('div') } })
  app.mount({})
  return { value, unmount: () => app.unmount() }
}

afterEach(() => { vi.useRealTimers() })

describe('NA-0210 useGuacdKeepAlive', () => {
  it('sends nop every 5 s after start, restarts cleanly and stops on demand', () => {
    vi.useFakeTimers()
    const sent: string[] = []
    const { value: keepAlive, unmount } = mountComposable(() => useGuacdKeepAlive(data => sent.push(data)))
    expect(keepAlive.isRunning()).toBe(false)
    keepAlive.start()
    keepAlive.start() // restart must not double the interval
    vi.advanceTimersByTime(15_000)
    expect(sent).toEqual(['3.nop;', '3.nop;', '3.nop;'])
    keepAlive.stop()
    keepAlive.stop()
    vi.advanceTimersByTime(10_000)
    expect(sent).toHaveLength(3)
    expect(keepAlive.isRunning()).toBe(false)
    unmount()
  })

  it('follows the connected state when given an active getter', async () => {
    vi.useFakeTimers()
    const send = vi.fn()
    const connected = ref(false)
    const { value: keepAlive, unmount } = mountComposable(() => useGuacdKeepAlive(send, () => connected.value))
    expect(keepAlive.isRunning()).toBe(false)
    connected.value = true
    await nextTick()
    vi.advanceTimersByTime(5000)
    expect(send).toHaveBeenCalledTimes(1)
    connected.value = false
    await nextTick()
    vi.advanceTimersByTime(20_000)
    expect(send).toHaveBeenCalledTimes(1)
    expect(keepAlive.isRunning()).toBe(false)
    unmount()
  })

  it('stops the keep-alive when the owning component unmounts', () => {
    vi.useFakeTimers()
    const send = vi.fn()
    const { value: keepAlive, unmount } = mountComposable(() => useGuacdKeepAlive(send))
    keepAlive.start()
    unmount()
    vi.advanceTimersByTime(20_000)
    expect(send).not.toHaveBeenCalled()
    expect(keepAlive.isRunning()).toBe(false)
  })
})

describe('NA-0210 useTransientVisibility', () => {
  it('shows while active only for the configured time and hides when inactive', async () => {
    vi.useFakeTimers()
    const active = ref(false)
    const { value: visible, unmount } = mountComposable(() => useTransientVisibility(() => active.value, 6000))
    expect(visible.value).toBe(false)
    active.value = true
    await nextTick()
    expect(visible.value).toBe(true)
    vi.advanceTimersByTime(5999)
    expect(visible.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(visible.value).toBe(false)
    active.value = false
    await nextTick()
    active.value = true
    await nextTick()
    expect(visible.value).toBe(true)
    active.value = false
    await nextTick()
    expect(visible.value).toBe(false)
    unmount()
  })

  it('clears a pending timer on unmount', () => {
    vi.useFakeTimers()
    const active = ref(true)
    const { value: visible, unmount } = mountComposable(() => useTransientVisibility(() => active.value, 6000))
    expect(visible.value).toBe(true)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
