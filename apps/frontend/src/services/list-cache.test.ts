import { beforeEach, expect, it, vi } from 'vitest'
import { agentService } from './agent.service'
import { portForwardingService } from './portForwarding.service'
import { snippetGroupService, snippetService } from './snippet.service'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/services/api', () => ({ api, default: api }))

const snippet = { name: 'a', command: 'b' } as never, forwarding = {} as never
beforeEach(() => { vi.clearAllMocks(); api.get.mockResolvedValue({ data: [] }) })

// A refused or unanswered change may still have happened on the server: the next list must come from there.
it.each<[string, () => Promise<unknown>, () => Promise<unknown>]>([
  ['snippet created', () => snippetService.create(snippet), () => snippetService.list()],
  ['snippet changed', () => snippetService.update(1, snippet), () => snippetService.list()],
  ['snippet removed', () => snippetService.remove(1), () => snippetService.list()],
  ['group created', () => snippetGroupService.create({ name: 'a' } as never), () => snippetGroupService.list()],
  ['group changed', () => snippetGroupService.update(1, {}), () => snippetGroupService.list()],
  ['group removed', () => snippetGroupService.remove(1), () => snippetGroupService.list()],
  ['agent created', () => agentService.create({ name: 'a' }), () => agentService.list()],
  ['agent revoked', () => agentService.revoke(1), () => agentService.list()],
  ['agent removed', () => agentService.permanentDelete(1), () => agentService.list()],
  ['agent reactivated', () => agentService.reactivate(1), () => agentService.list()],
  ['default agent', () => agentService.setDefault(1), () => agentService.list()],
  ['tunnel created', () => portForwardingService.create(1, forwarding), () => portForwardingService.listAll()],
  ['tunnel changed', () => portForwardingService.update(1, 1, {}), () => portForwardingService.listAll()],
  ['tunnel removed', () => portForwardingService.remove(1, 1), () => portForwardingService.listAll()],
])('%s: the list is read again, even when the change fails', async (_, change, list) => {
  await list(); await list(); const before = api.get.mock.calls.length
  for (const method of [api.post, api.put, api.patch, api.delete]) method.mockRejectedValue(new Error('x'))
  await expect(change()).rejects.toThrow('x'); await list(); expect(api.get).toHaveBeenCalledTimes(before + 1)
  for (const method of [api.post, api.put, api.patch, api.delete]) method.mockResolvedValue({ data: {} })
  await change(); await list(); expect(api.get).toHaveBeenCalledTimes(before + 2)
})
