import { describe, expect, it, vi } from 'vitest'
import {
  GuacdClipboardStreamDecoder,
  GuacdDisplayCommandDecoder,
  GuacdInstructionBuffer,
  createGuacdAckResponse,
  createGuacdSyncResponse,
  encodeGuacdInstruction,
  encodeGuacdKey,
  encodeGuacdClipboardText,
  encodeGuacdMouse,
  encodeGuacdSize,
  encodeGuacdNop,
  GUACD_KEEPALIVE_INTERVAL_MS,
  guacdStatusMessageKey,
  resolveGuacdErrorMessage,
  formatGuacdError,
  keysymFromKeyboardEvent,
  startGuacdKeepAlive,
  resolveGuacdDisplayMetrics,
} from './graphical-guacd-client'

describe('graphical-guacd-client', () => {
  it.each([['NaN', '0'], ['0', 'Infinity'], ['bad', '-Infinity']])('rejects malformed official image coordinates %s/%s', (x, y) => {
    const decoder = new GuacdDisplayCommandDecoder()
    expect(decoder.decode({ opcode: 'img', args: ['3', '14', '-2', 'image/png', x, y] })).toBeNull()
    decoder.decode({ opcode: 'blob', args: ['3', 'YWJj'] })
    expect(decoder.decode({ opcode: 'end', args: ['3'] })).toBeNull()
  })

  it('starts a new path after clip while allowing an immediate fill of the clipped path', () => {
    const decoder = new GuacdDisplayCommandDecoder()
    const rectA = { opcode: 'rect', args: ['0', '0', '0', '10', '10'] }
    decoder.decode(rectA)
    decoder.decode({ opcode: 'clip', args: ['0'] })
    expect(decoder.decode({ opcode: 'cfill', args: ['14', '0', '0', '0', '255', '255'] })).toMatchObject({ x: 0, y: 0, width: 10, height: 10 })
    decoder.decode(rectA)
    decoder.decode({ opcode: 'clip', args: ['0'] })
    decoder.decode({ opcode: 'rect', args: ['0', '20', '20', '5', '5'] })
    expect(decoder.decode({ opcode: 'cfill', args: ['14', '0', '0', '0', '255', '255'] })).toEqual({
      type: 'fillRect', mask: 14, layer: '0', x: 20, y: 20, width: 5, height: 5, color: 'rgba(0, 0, 255, 1)',
    })
  })

  it('decodes official wire image destinations instead of painting offscreen buffers on layer zero', () => {
    const decoder = new GuacdDisplayCommandDecoder()
    const buffer = new GuacdInstructionBuffer()
    const wire = '3.img,1.3,2.14,2.-2,9.image/png,2.11,1.7;4.blob,1.3,4.YWJj;3.end,1.3;'
    const commands = buffer.push(wire).map(instruction => decoder.decode(instruction)).filter(Boolean)
    expect(commands).toEqual([{ type: 'image', mask: 14, layer: '-2', mimeType: 'image/png', x: 11, y: 7, data: 'YWJj' }])
  })

  it('preserves independent paths and multiple rectangles across interleaved layer fills', () => {
    const decoder = new GuacdDisplayCommandDecoder()
    decoder.decode({ opcode: 'rect', args: ['-2', '0', '0', '11', '16'] })
    decoder.decode({ opcode: 'rect', args: ['0', '10', '20', '30', '40'] })
    decoder.decode({ opcode: 'rect', args: ['0', '50', '60', '70', '80'] })
    expect(decoder.decode({ opcode: 'cfill', args: ['2', '-2', '0', '0', '0', '255'] })).toEqual({
      type: 'fillRect', mask: 2, layer: '-2', x: 0, y: 0, width: 11, height: 16, color: 'rgba(0, 0, 0, 1)',
    })
    expect(decoder.decode({ opcode: 'cfill', args: ['14', '0', '0', '0', '255', '255'] })).toEqual({
      type: 'fillRect', mask: 14, layer: '0', x: 10, y: 20, width: 30, height: 40, color: 'rgba(0, 0, 255, 1)',
      rects: [{ layer: '0', x: 10, y: 20, width: 30, height: 40 }, { layer: '0', x: 50, y: 60, width: 70, height: 80 }],
    })
    expect(decoder.decode({ opcode: 'cfill', args: ['14', '0', '255', '0', '0', '255'] })).toBeNull()
  })

  it('drops pending paths on layer disposal and decoder reset', () => {
    const decoder = new GuacdDisplayCommandDecoder()
    decoder.decode({ opcode: 'rect', args: ['-2', '0', '0', '11', '16'] })
    decoder.decode({ opcode: 'dispose', args: ['-2'] })
    expect(decoder.decode({ opcode: 'cfill', args: ['14', '-2', '0', '0', '0', '255'] })).toBeNull()
    decoder.decode({ opcode: 'rect', args: ['0', '0', '0', '11', '16'] })
    decoder.reset()
    expect(decoder.decode({ opcode: 'cfill', args: ['14', '0', '0', '0', '0', '255'] })).toBeNull()
  })

  it('encodes Guacamole instructions', () => {
    expect(encodeGuacdInstruction('sync', '123')).toBe('4.sync,3.123;')
  })

  it('parses complete and partial instructions', () => {
    const buffer = new GuacdInstructionBuffer()

    expect(buffer.push('4.sync')).toEqual([])
    expect(buffer.push(',3.123;3.nop;')).toEqual([
      { opcode: 'sync', args: ['123'] },
      { opcode: 'nop', args: [] },
    ])
  })

  it('creates sync response for server sync instruction', () => {
    expect(createGuacdSyncResponse({ opcode: 'sync', args: ['456'] })).toBe('4.sync,3.456;')
    expect(createGuacdSyncResponse({ opcode: 'nop', args: [] })).toBeNull()
  })

  it('creates ack response for server blob instruction', () => {
    expect(createGuacdAckResponse({ opcode: 'blob', args: ['8', 'abc'] })).toBe('3.ack,1.8,2.OK,1.0;')
    expect(createGuacdAckResponse({ opcode: 'sync', args: ['123'] })).toBeNull()
  })

  it('encodes mouse, key and size instructions', () => {
    expect(encodeGuacdMouse(12.4, 20.6, 1)).toBe('5.mouse,2.12,2.21,1.1;')
    expect(encodeGuacdKey(0xff0d, true)).toBe('3.key,5.65293,1.1;')
    expect(encodeGuacdSize(1280, 720, 96)).toBe('4.size,4.1280,3.720,2.96;')
  })

  it('resolves HiDPI display metrics for graphical sessions', () => {
    expect(resolveGuacdDisplayMetrics(1280, 720, 1)).toEqual({
      width: 1280,
      height: 720,
      dpi: 96,
      scale: 1,
    })
    expect(resolveGuacdDisplayMetrics(1280, 720, 1.5)).toEqual({
      width: 1920,
      height: 1080,
      dpi: 144,
      scale: 1.5,
    })
    expect(resolveGuacdDisplayMetrics(1280, 720, 3)).toEqual({
      width: 2560,
      height: 1440,
      dpi: 192,
      scale: 2,
    })
  })

  it('encodes clipboard text stream instructions', () => {
    expect(encodeGuacdClipboardText('olá', 7)).toEqual([
      '9.clipboard,1.7,24.text/plain;charset=utf-8;',
      '4.blob,1.7,8.b2zDoQ==;',
      '3.end,1.7;',
    ])
  })

  it('decodes remote clipboard text stream instructions', () => {
    const decoder = new GuacdClipboardStreamDecoder()

    expect(decoder.decode({ opcode: 'clipboard', args: ['3', 'text/plain;charset=utf-8'] })).toBeNull()
    expect(decoder.decode({ opcode: 'blob', args: ['3', 'b2'] })).toBeNull()
    expect(decoder.decode({ opcode: 'blob', args: ['3', 'zDoQ=='] })).toBeNull()
    expect(decoder.decode({ opcode: 'end', args: ['3'] })).toEqual({
      streamIndex: '3',
      text: 'olá',
    })
  })

  it('ignores non-text clipboard streams', () => {
    const decoder = new GuacdClipboardStreamDecoder()

    expect(decoder.decode({ opcode: 'clipboard', args: ['4', 'image/png'] })).toBeNull()
    expect(decoder.decode({ opcode: 'blob', args: ['4', 'abc'] })).toBeNull()
    expect(decoder.decode({ opcode: 'end', args: ['4'] })).toBeNull()
  })

  it('maps keyboard events to Guacamole keysyms', () => {
    expect(keysymFromKeyboardEvent({ key: 'a' })).toBe(97)
    expect(keysymFromKeyboardEvent({ key: 'Enter' })).toBe(0xff0d)
    expect(keysymFromKeyboardEvent({ key: 'F2' })).toBe(0xffbf)
    // NA-0217: Ctrl/Meta shortcuts keep lowercase keysyms; an uppercase keysym makes the server inject Shift.
    expect(keysymFromKeyboardEvent({ key: 'x', ctrlKey: true })).toBe(0x78)
    expect(keysymFromKeyboardEvent({ key: 'V', ctrlKey: true })).toBe(0x76)
    expect(keysymFromKeyboardEvent({ key: 'v', metaKey: true })).toBe(0x76)
    expect(keysymFromKeyboardEvent({ key: 'V', ctrlKey: true, shiftKey: true })).toBe(0x56)
    expect(keysymFromKeyboardEvent({ key: '1', ctrlKey: true })).toBe(0x31)
    expect(keysymFromKeyboardEvent({ key: 'Unidentified' })).toBeNull()
  })

  it('decodes basic display commands', () => {
    const decoder = new GuacdDisplayCommandDecoder()

    expect(decoder.decode({ opcode: 'size', args: ['0', '1024', '768'] })).toEqual({
      type: 'resize',
      layer: '0',
      width: 1024,
      height: 768,
    })
    expect(decoder.decode({ opcode: 'rect', args: ['4', '0', '10', '20', '30', '40'] })).toBeNull()
    expect(decoder.decode({ opcode: 'cfill', args: ['4', '0', '255', '128', '0', '255'] })).toEqual({
      type: 'fillRect',
      mask: 4,
      layer: '0',
      x: 10,
      y: 20,
      width: 30,
      height: 40,
      color: 'rgba(255, 128, 0, 1)',
    })
    expect(decoder.decode({ opcode: 'png', args: ['0', '0', '12', '34', 'abc'] })).toEqual({
      type: 'image',
      layer: '0',
      mimeType: 'image/png',
      x: 12,
      y: 34,
      data: 'abc',
    })
    expect(decoder.decode({ opcode: 'copy', args: ['0', '1', '2', '30', '40', '4', '0', '50', '60'] })).toEqual({
      type: 'copy',
      mask: 4,
      srcLayer: '0',
      srcX: 1,
      srcY: 2,
      width: 30,
      height: 40,
      dstLayer: '0',
      dstX: 50,
      dstY: 60,
    })
    expect(decoder.decode({ opcode: 'cursor', args: ['1', '2', '-1', '3', '4', '16', '24'] })).toEqual({
      type: 'cursor',
      hotspotX: 1,
      hotspotY: 2,
      srcLayer: '-1',
      srcX: 3,
      srcY: 4,
      width: 16,
      height: 24,
    })
  })

  it('decodes streamed image updates', () => {
    const decoder = new GuacdDisplayCommandDecoder()

    expect(decoder.decode({ opcode: 'img', args: ['8', 'image/png', '4', '0', '12', '34'] })).toBeNull()
    expect(decoder.decode({ opcode: 'blob', args: ['8', 'abc'] })).toBeNull()
    expect(decoder.decode({ opcode: 'blob', args: ['8', '123'] })).toBeNull()
    expect(decoder.decode({ opcode: 'end', args: ['8'] })).toEqual({
      type: 'image',
      layer: '0',
      mimeType: 'image/png',
      x: 12,
      y: 34,
      data: 'abc123',
    })
  })

  it('decodes streamed image updates with any browser image MIME', () => {
    const decoder = new GuacdDisplayCommandDecoder()

    expect(decoder.decode({ opcode: 'img', args: ['9', 'image/webp', '4', '0', '22', '33'] })).toBeNull()
    expect(decoder.decode({ opcode: 'blob', args: ['9', 'webp-data'] })).toBeNull()
    expect(decoder.decode({ opcode: 'end', args: ['9'] })).toEqual({
      type: 'image',
      layer: '0',
      mimeType: 'image/webp',
      x: 22,
      y: 33,
      data: 'webp-data',
    })
  })

  it('decodes streamed image updates without composite mode', () => {
    const decoder = new GuacdDisplayCommandDecoder()

    expect(decoder.decode({ opcode: 'img', args: ['11', 'image/png', '-1', '368', '180'] })).toBeNull()
    expect(decoder.decode({ opcode: 'blob', args: ['11', 'cursor-data'] })).toBeNull()
    expect(decoder.decode({ opcode: 'end', args: ['11'] })).toEqual({
      type: 'image',
      layer: '-1',
      mimeType: 'image/png',
      x: 368,
      y: 180,
      data: 'cursor-data',
    })
  })

  it('decodes streamed image updates defensively when MIME is missing', () => {
    const decoder = new GuacdDisplayCommandDecoder()

    expect(decoder.decode({ opcode: 'img', args: ['10', '4', '0', '44', '55'] })).toBeNull()
    expect(decoder.decode({ opcode: 'blob', args: ['10', 'png-data'] })).toBeNull()
    expect(decoder.decode({ opcode: 'end', args: ['10'] })).toEqual({
      type: 'image',
      layer: '0',
      mimeType: 'image/png',
      x: 44,
      y: 55,
      data: 'png-data',
    })
  })
})

describe('NA-0210 guacd keep-alive and status messages', () => {
  it('encodes the protocol nop instruction', () => {
    expect(encodeGuacdNop()).toBe('3.nop;')
  })

  it('sends a nop every interval until stopped, and stopping twice is harmless', () => {
    const sent: string[] = []
    let tick: (() => void) | null = null
    let cleared = 0
    const stop = startGuacdKeepAlive(data => sent.push(data), GUACD_KEEPALIVE_INTERVAL_MS, {
      setInterval: (cb, ms) => { expect(ms).toBe(5000); tick = cb; return 'handle' },
      clearInterval: handle => { expect(handle).toBe('handle'); cleared += 1 },
    })
    tick!(); tick!()
    expect(sent).toEqual(['3.nop;', '3.nop;'])
    stop(); stop()
    expect(cleared).toBe(1)
  })

  it('keeps the guacd idle timeout well below the keep-alive margin', () => {
    // guacd drops a user after ~15 s without instructions.
    expect(GUACD_KEEPALIVE_INTERVAL_MS).toBeLessThanOrEqual(5000)
  })

  it('maps known Guacamole status codes to user-facing message keys', () => {
    expect(guacdStatusMessageKey('776')).toBe('clientTimeout')
    expect(guacdStatusMessageKey('769')).toBe('remoteUnauthorized')
    expect(guacdStatusMessageKey('519')).toBe('upstreamUnreachable')
    expect(guacdStatusMessageKey('514')).toBe('upstreamTimeout')
    expect(guacdStatusMessageKey('999')).toBeNull()
    expect(guacdStatusMessageKey(undefined)).toBeNull()
    expect(guacdStatusMessageKey('abc')).toBeNull()
  })
})

describe('NA-0210 guacd error messages and default timers', () => {
  it('prefers credential retry, then a known status, then the raw message', () => {
    expect(resolveGuacdErrorMessage(['Aborted. See logs.', '776'], true, 'x')).toEqual({ key: 'rdpCredentialsRequired' })
    expect(resolveGuacdErrorMessage(['Aborted. See logs.', '776'], false, 'x')).toEqual({ key: 'clientTimeout' })
    expect(resolveGuacdErrorMessage(['Algo novo', '512'], false, 'x')).toEqual({ key: 'remoteProtocol', params: { message: 'Algo novo' } })
    expect(resolveGuacdErrorMessage([], false, 'gateway')).toEqual({ key: 'remoteProtocol', params: { message: 'gateway' } })
  })

  it('formats the translated error message', () => {
    const t = (key: string, params: Record<string, string>): string => `${key}|${JSON.stringify(params)}`
    expect(formatGuacdError(t, ['Aborted. See logs.', '776'], false, 'x')).toBe('graphicalSession.errors.clientTimeout|{}')
    expect(formatGuacdError(t, ['Outro', '512'], false, 'x')).toBe('graphicalSession.errors.remoteProtocol|{"message":"Outro"}')
  })

  it('uses the global timers by default', () => {
    vi.useFakeTimers()
    try {
      const sent: string[] = []
      const stop = startGuacdKeepAlive(data => sent.push(data))
      vi.advanceTimersByTime(10_000)
      stop()
      vi.advanceTimersByTime(10_000)
      expect(sent).toEqual(['3.nop;', '3.nop;'])
    } finally { vi.useRealTimers() }
  })
})
