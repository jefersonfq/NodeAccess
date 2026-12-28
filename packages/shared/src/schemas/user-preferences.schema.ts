import { z } from 'zod'
import { partialWithoutDefaults } from './partial-without-defaults.js'

export const TerminalThemeNameSchema = z.enum(['dark', 'nodeaccess-operations', 'low-light', 'high-contrast', 'dracula', 'solarized', 'one-dark', 'nord', 'tokyo-night'])
export const TerminalPresetSchema = z.enum(['auto', 'windows', 'linux', 'macos', 'custom'])
export const RightClickModeSchema = z.enum(['paste', 'browser-menu', 'host-switcher', 'default'])
export const MultilinePasteModeSchema = z.enum(['always', 'more-than-5', 'never'])
export const SnippetShortcutModeSchema = z.enum(['default', 'ctrl-space', 'disabled'])
export const SnippetPickerViewSchema   = z.enum(['flat', 'grouped'])
export const SnippetPageViewSchema     = z.enum(['flat', 'grouped'])
export const HostSwitcherShortcutModeSchema = z.enum(['default', 'disabled'])
export const HostDisplayModeSchema = z.enum(['cards', 'list'])
export const HostsDefaultViewSchema = z.enum(['home', 'list'])
export const UiThemeModeSchema = z.enum(['dark', 'light'])
export const TerminalDisplayModeSchema = z.enum(['standard', 'workspace', 'sessions', 'focus'])
export const TerminalSidebarPositionSchema = z.enum(['left', 'right'])
export const GraphicalOpenModeSchema = z.enum(['dedicated', 'tab'])

/** Ids of guidance already read. A free id (not a list of names) keeps older versions able to read newer data. */
export const SeenNoticesSchema = z.array(z.string().regex(/^[a-z][a-z-]{0,39}$/)).max(40)

export const UserTerminalPreferencesSchema = z.object({
  preset: TerminalPresetSchema.default('auto'),
  fontSize: z.number().int().min(10).max(24).default(14),
  fontFamily: z.string().min(1).max(255),
  theme: TerminalThemeNameSchema.default('dark'),
  rightClickMode: RightClickModeSchema.default('paste'),
  multilinePasteMode: MultilinePasteModeSchema.default('always'),
  middleClickPasteEnabled: z.boolean().default(true),
  autoFullscreenOnConnect: z.boolean().default(false),
  graphicalOpenMode: GraphicalOpenModeSchema.default('dedicated'),
  snippetShortcutMode: SnippetShortcutModeSchema.default('default'),
  hostSwitcherShortcutMode: HostSwitcherShortcutModeSchema.default('default'),
  showTerminalToolbar: z.boolean().default(true),
  sidebarRailPosition: TerminalSidebarPositionSchema.default('right'),
  autocompleteEnabled: z.boolean().default(true),
  aiAssistantEnabled: z.boolean().default(true),
})

export const UserHostPreferencesSchema = z.object({
  displayMode: HostDisplayModeSchema.default('cards'),
  favoriteHostIds: z.array(z.number().int().positive()).default([]),
  recentHostIds: z.array(z.number().int().positive()).max(8).default([]),
  quickAccessCollapsed: z.boolean().default(true),
  productivityCollapsed: z.boolean().default(false),
  foldersPanelExpanded: z.boolean().default(false),
  groupsPanelExpanded: z.boolean().default(false),
  tagsPanelExpanded: z.boolean().default(false),
  hostsDefaultView: HostsDefaultViewSchema.default('home'),
  homeMaxFavorites: z.number().int().min(5).max(30).default(6),
  homeMaxRecents: z.number().int().min(5).max(30).default(6),
  sidebarWidth: z.number().int().min(224).max(360).default(224),
})

export const UserSnippetPreferencesSchema = z.object({
  pickerView: SnippetPickerViewSchema.default('flat'),
  pageView:   SnippetPageViewSchema.default('flat'),
})

export const UserPreferencesSchema = z.object({
  ui: z.object({
    themeMode: UiThemeModeSchema.default('dark'),
    autoCollapseSidebarOnTerminal: z.boolean().default(false),
    terminalDisplayMode: TerminalDisplayModeSchema.default('workspace'),
    seenNotices: SeenNoticesSchema.optional(),
  }),
  terminal: UserTerminalPreferencesSchema,
  hosts:    UserHostPreferencesSchema,
  snippets: UserSnippetPreferencesSchema.prefault({}),
})

export const PatchUserPreferencesSchema = z.object({
  ui: z.object({
    themeMode: UiThemeModeSchema.optional(),
    autoCollapseSidebarOnTerminal: z.boolean().optional(),
    terminalDisplayMode: TerminalDisplayModeSchema.optional(),
    seenNotices: SeenNoticesSchema.optional(),
  }).optional(),
  terminal: partialWithoutDefaults(UserTerminalPreferencesSchema).optional(),
  hosts:    partialWithoutDefaults(UserHostPreferencesSchema).optional(),
  snippets: partialWithoutDefaults(UserSnippetPreferencesSchema).optional(),
})

export type TerminalThemeName = z.infer<typeof TerminalThemeNameSchema>
export type TerminalPreset = z.infer<typeof TerminalPresetSchema>
export type RightClickMode = z.infer<typeof RightClickModeSchema>
export type MultilinePasteMode = z.infer<typeof MultilinePasteModeSchema>
export type SnippetShortcutMode    = z.infer<typeof SnippetShortcutModeSchema>
export type SnippetPickerView      = z.infer<typeof SnippetPickerViewSchema>
export type SnippetPageView        = z.infer<typeof SnippetPageViewSchema>
export type UserSnippetPreferences = z.infer<typeof UserSnippetPreferencesSchema>
export type HostSwitcherShortcutMode = z.infer<typeof HostSwitcherShortcutModeSchema>
export type HostDisplayMode = z.infer<typeof HostDisplayModeSchema>
export type HostsDefaultView = z.infer<typeof HostsDefaultViewSchema>
export type UiThemeMode = z.infer<typeof UiThemeModeSchema>
export type TerminalDisplayMode = z.infer<typeof TerminalDisplayModeSchema>
export type TerminalSidebarPosition = z.infer<typeof TerminalSidebarPositionSchema>
export type GraphicalOpenMode = z.infer<typeof GraphicalOpenModeSchema>
export type UserTerminalPreferences = z.infer<typeof UserTerminalPreferencesSchema>
export type UserHostPreferences = z.infer<typeof UserHostPreferencesSchema>
export type UserPreferences = z.infer<typeof UserPreferencesSchema>
export type PatchUserPreferencesDto = z.infer<typeof PatchUserPreferencesSchema>
