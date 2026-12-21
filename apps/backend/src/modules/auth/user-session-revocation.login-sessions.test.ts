import { describe, expect, it, vi } from 'vitest'
import type { AppEventBus } from '../app-events/app-event.bus.js'
import type { SessionsRepository } from '../sessions/sessions.repository.js'
import type { SessionRuntimeControlBus } from '../sessions/session-runtime-control.bus.js'
import { UserSessionRevocationService } from './user-session-revocation.service.js'

describe('NA-0226 closing the terminals of specific login sessions', () => {
  function setup(found: Array<{ id: number }>) {
    const bus = { onEvent: vi.fn(), publish: vi.fn().mockResolvedValue(undefined) }
    const repo = { findActiveByLoginSessionRefs: vi.fn().mockResolvedValue(found), findActiveAuthenticatedByPrincipal: vi.fn() }
    const control = { closeSession: vi.fn((id: number) => Promise.resolve({ closed: id !== 99, handledByRuntime: true })) }
    const closer = { closeRevokedByUser: vi.fn(), closeByLoginSessions: vi.fn().mockResolvedValue(1) }
    const service = new UserSessionRevocationService(bus as unknown as AppEventBus, repo as unknown as SessionsRepository, control as unknown as SessionRuntimeControlBus, closer)
    return { service, repo, control, bus, closer }
  }
  it('closes only the sessions opened by the given refs, through the runtime control used by revoke-all', async () => {
    const { service, repo, control } = setup([{ id: 3 }, { id: 4 }])
    expect(await service.closeLoginSessions(7, 41, ['a'.repeat(32)])).toBe(2)
    expect(repo.findActiveByLoginSessionRefs).toHaveBeenCalledWith(7, 41, ['a'.repeat(32)])
    expect(control.closeSession.mock.calls.map(call => [call[0], call[2]])).toEqual([[3, 'session_revoked'], [4, 'session_revoked']])
    expect(repo.findActiveAuthenticatedByPrincipal).not.toHaveBeenCalled()
  })
  it('reports unconfirmed closes and does nothing when no terminal is open', async () => {
    expect(await setup([{ id: 3 }, { id: 99 }]).service.closeLoginSessions(7, 41, ['a'.repeat(32)])).toBe(1)
    const empty = setup([])
    expect(await empty.service.closeLoginSessions(7, 41, ['a'.repeat(32)])).toBe(0)
    expect(empty.control.closeSession).not.toHaveBeenCalled()
  })
  it('publishes an internal event so every runtime closes the tunnels of those login sessions', async () => {
    const { service, bus, closer } = setup([])
    await service.closeLoginSessions(7, 41, ['a'.repeat(32)])
    expect(bus.publish).toHaveBeenCalledWith(expect.objectContaining({ type: 'login_sessions_revoked', tenantId: 7, userId: 41, refs: ['a'.repeat(32)] }))
    const handler = bus.onEvent.mock.calls[0]![0] as (event: unknown) => Promise<void>
    await handler({ type: 'login_sessions_revoked', tenantId: 7, userId: 41, refs: ['a'.repeat(32)], changedAt: 'now' })
    expect(closer.closeByLoginSessions).toHaveBeenCalledWith(7, 41, ['a'.repeat(32)])
    expect(closer.closeRevokedByUser).not.toHaveBeenCalled()
  })
  it('still closes the terminals, and this runtime\'s tunnels, when the event cannot be published', async () => {
    const { service, bus, closer } = setup([{ id: 3 }])
    bus.publish.mockRejectedValueOnce(new Error('redis down'))
    expect(await service.closeLoginSessions(7, 41, ['a'.repeat(32)])).toBe(1)
    expect(closer.closeByLoginSessions).toHaveBeenCalledWith(7, 41, ['a'.repeat(32)])
  })
})
