import { beforeEach, describe, expect, it, vi } from 'vitest'
import { broadcastEnabled, broadcastInput, registerBroadcastSender, setBroadcastTargets, unregisterBroadcastSender } from './useTerminalBroadcast'

const data = new Uint8Array([97])
const send = { a: vi.fn(), b: vi.fn(), hidden: vi.fn() }

describe('useTerminalBroadcast', () => {
  beforeEach(() => {
    for (const [id, fn] of Object.entries(send)) { fn.mockReset(); registerBroadcastSender(id, fn) }
    broadcastEnabled.value = true
    setBroadcastTargets(['a', 'b'])
  })

  it('mirrors only to the other visible panes', () => {
    broadcastInput(data, 'a')
    expect(send.b).toHaveBeenCalledExactlyOnceWith(data)
    expect(send.a).not.toHaveBeenCalled()
    expect(send.hidden).not.toHaveBeenCalled()
  })

  it('ignores input coming from a tab outside the split', () => {
    broadcastInput(data, 'hidden')
    expect(send.a).not.toHaveBeenCalled()
    expect(send.b).not.toHaveBeenCalled()
  })

  it('stops sending to a pane as soon as it leaves the split', () => {
    setBroadcastTargets(['a', 'hidden'])
    broadcastInput(data, 'a')
    expect(send.b).not.toHaveBeenCalled()
    expect(send.hidden).toHaveBeenCalledOnce()
  })

  it('sends nothing without targets, when disabled or after unregistering', () => {
    setBroadcastTargets([])
    broadcastInput(data, 'a')
    setBroadcastTargets(['a', 'b'])
    broadcastEnabled.value = false
    broadcastInput(data, 'a')
    broadcastEnabled.value = true
    unregisterBroadcastSender('b')
    broadcastInput(data, 'a')
    expect(send.b).not.toHaveBeenCalled()
  })
})
