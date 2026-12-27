import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref } from 'vue'
import { markNoticeSeen, noticesReady, seenNotices } from './context-notices.service'
import { initUserPreferencesSync } from './user-preferences.service'

const mocks = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), auth: {} as { user: { id: number } | null; isAuthenticated: boolean } }))
vi.mock('./user.service', () => ({ userService: { getPreferences: mocks.get, updatePreferences: mocks.update } }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => mocks.auth }))
vi.mock('@/stores/ui', () => ({ useUiStore: () => ({ themeMode: 'dark', autoCollapseSidebarOnTerminal: false, terminalDisplayMode: 'workspace', setThemeMode: vi.fn(), setAutoCollapseSidebarOnTerminal: vi.fn(), setTerminalDisplayMode: vi.fn() }) }))
vi.mock('./host-view-preferences.service', () => ({ applyHostPreferenceSnapshot: vi.fn(), getHostPreferenceSnapshot: () => ({}) }))
vi.mock('./snippet-view-preferences.service', () => ({ applySnippetPreferenceSnapshot: vi.fn(), getSnippetPreferenceSnapshot: () => ({}) }))
vi.mock('./host-quick-access.service', () => ({ applyHostQuickAccessSnapshot: vi.fn(), getHostQuickAccessSnapshot: () => ({}) }))
vi.mock('@/composables/terminal-preferences', () => ({ applyTerminalPreferenceSnapshot: vi.fn(), getTerminalPreferenceSnapshot: () => ({}) }))
vi.mock('@/composables/usePlatform', () => ({ hostSwitcherShortcutMode: ref('default'), snippetShortcutMode: ref('default'), setHostSwitcherShortcutMode: vi.fn(), setSnippetShortcutMode: vi.fn() }))

const saved = (seen?: string[]): unknown => ({ data: { ui: { themeMode: 'dark', seenNotices: seen }, terminal: {}, hosts: {} } })
const flush = async (): Promise<void> => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await nextTick() } }

describe('guidance already read follows the account (NA-0234)', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis) })
  it('loads per person, saves "Entendi" and never leaks to the next account', async () => {
    mocks.auth = reactive({ user: { id: 1 }, isAuthenticated: true })
    mocks.get.mockResolvedValueOnce(saved(['audit'])); mocks.update.mockResolvedValue(saved(['audit', 'credentials']))
    initUserPreferencesSync(); expect(noticesReady.value).toBe(false)
    await flush(); expect(noticesReady.value).toBe(true); expect(seenNotices.value).toEqual(['audit'])

    markNoticeSeen('credentials'); await flush(); await vi.advanceTimersByTimeAsync(400)
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ ui: expect.objectContaining({ seenNotices: ['audit', 'credentials'] }) as unknown }))

    mocks.get.mockRejectedValueOnce(new Error('offline')); mocks.auth.user = { id: 2 }
    await flush(); expect(seenNotices.value).toEqual([]); expect(noticesReady.value).toBe(true)
  })
})
