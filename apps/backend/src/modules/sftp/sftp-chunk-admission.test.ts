import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FastifyRequest } from 'fastify'
import { SftpChunkAdmission } from './sftp-chunk-admission.js'
function request(actor: number, tenant = 1) {
  const raw = Object.assign(new EventEmitter(), { destroy: vi.fn() })
  return { jwtUser: { sub: String(actor), tenantId: tenant }, raw } as unknown as FastifyRequest
}
afterEach(() => vi.useRealTimers())
describe('bounded chunk bodies before parsing', () => {
  it('limits actor, tenant and process independently, including replay', () => {
    vi.useFakeTimers(); const admission = new SftpChunkAdmission(), first = request(1)
    admission.acquire(first)
    expect(() => admission.acquire(request(1))).toThrow()
    for (const actor of [2, 3, 4]) admission.acquire(request(actor))
    expect(() => admission.acquire(request(5))).toThrow()
    for (const actor of [1, 2, 3, 4]) admission.acquire(request(actor, 2))
    expect(() => admission.acquire(request(1, 3))).toThrow()
    admission.release(first); admission.release(first); admission.acquire(request(5))
    vi.runAllTimers()
  })
  it('releases a stalled body but retains parsed data until handler settles after HTTP abort', () => {
    vi.useFakeTimers(); const admission = new SftpChunkAdmission(), first = request(1)
    admission.acquire(first); vi.advanceTimersByTime(30_000); expect((first.raw as unknown as { destroy: ReturnType<typeof vi.fn> }).destroy).toHaveBeenCalled()
    const second = request(1); admission.acquire(second); admission.parsed(second)
    second.raw.emit('aborted'); vi.advanceTimersByTime(300_000)
    expect(() => admission.acquire(request(1))).toThrow()
    admission.release(second); const third = request(1); admission.acquire(third); admission.release(third)
  })
})
