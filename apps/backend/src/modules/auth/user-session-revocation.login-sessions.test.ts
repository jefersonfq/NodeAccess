import { describe, expect, it, vi } from 'vitest'
import type { AppEventBus } from '../app-events/app-event.bus.js'
import type { SessionsRepository } from '../sessions/sessions.repository.js'
import type { SessionRuntimeControlBus } from '../sessions/session-runtime-control.bus.js'
import { UserSessionRevocationService } from './user-session-revocation.service.js'

describe('NA-0226 closing the terminals of specific login sessions', () => {
  function setup(found: Array<{ id: number }>) {
    const bus = { onEvent: vi.fn() } as unknown as AppEventBus
    const repo = { findActiveByLoginSessionRefs: vi.fn().mockResolvedValue(found), findActiveAuthenticatedByPrincipal: vi.fn() }
    const control = { closeSession: vi.fn((id: number) => Promise.resolve({ closed: id !== 99, handledByRuntime: true })) }
    const service = new UserSessionRevocationService(bus, repo as unknown as SessionsRepository, control as unknown as SessionRuntimeControlBus)
    return { service, repo, control }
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
})
