/**
 * NodeAccess visual standard: the ONLY place where colors, radius, spacing and motion are defined.
 * Guide (what each name is for, and where to change what): docs/design/padrao-visual.md
 *
 * From here come the CSS variables (`--na-*`, applied in App.vue) and the component theme (naive-theme.ts).
 * Screens use those names and never a fixed color; tools/design/check-colors.mjs blocks new ones.
 */
export type ThemeMode = 'dark' | 'light'

/** Filled blue: the main action. Same in both themes. */
export const accentFill = { base: '#2f5cf5', hover: '#4a72f7', pressed: '#2449cc', text: '#ffffff' } as const

/** Three background levels (bg, surface, highlight), one blue for actions, and green/amber/red only for state. */
export const colors = {
  dark: {
    bg: '#0f1118',
    surface: '#171a24',
    highlight: '#222738',
    border: '#262b3b',
    borderStrong: '#363d52',
    textStrong: '#f4f6fc',
    text: '#d5daea',
    textMuted: '#a3abc2',
    textSubtle: '#8a93ac',
    accent: '#8ba4ff',
    accentHover: '#a5b8ff',
    accentPressed: '#6f8cf5',
    success: '#5fd39b',
    warning: '#f0bd55',
    danger: '#ff8f8f',
  },
  light: {
    bg: '#f5f7fd',
    surface: '#ffffff',
    highlight: '#ebeffc',
    border: '#dde3f2',
    borderStrong: '#c5cee4',
    textStrong: '#10162a',
    text: '#27304a',
    textMuted: '#55607c',
    textSubtle: '#5f6a86',
    accent: '#2f5cf5',
    accentHover: '#4a72f7',
    accentPressed: '#2449cc',
    success: '#0b7a4b',
    warning: '#8a5300',
    danger: '#c02637',
  },
} as const satisfies Record<ThemeMode, Record<string, string>>

/** Sizes shared by every screen. */
export const sizes = {
  radiusControl: '8px',
  radiusCard: '12px',
  spacePage: '24px',
  pageMax: '1600px',
  spaceSection: '16px',
  titleSize: '20px',
  motion: '160ms',
} as const

export const fontFamily = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif"

const soft = (color: string, percent: number): string => `color-mix(in srgb, ${color} ${percent}%, transparent)`

/** CSS variables of one theme. The second block keeps older names pointing to the same three levels. */
export function cssVariables(mode: ThemeMode): Record<string, string> {
  const c = colors[mode]
  return {
    '--na-bg': c.bg,
    '--na-surface': c.surface,
    '--na-highlight': c.highlight,
    '--na-border': c.border,
    '--na-border-strong': c.borderStrong,
    '--na-text-strong': c.textStrong,
    '--na-text': c.text,
    '--na-text-muted': c.textMuted,
    '--na-text-subtle': c.textSubtle,
    '--na-accent': c.accent,
    '--na-accent-fill': accentFill.base,
    '--na-accent-on-fill': accentFill.text,
    '--na-accent-soft': soft(c.accent, 13),
    '--na-success-text': c.success,
    '--na-warning-text': c.warning,
    '--na-danger-text': c.danger,
    '--na-font': fontFamily,
    '--na-radius-control': sizes.radiusControl,
    '--na-radius-card': sizes.radiusCard,
    '--na-space-page': sizes.spacePage,
    '--na-page-max': sizes.pageMax,
    '--na-space-section': sizes.spaceSection,
    '--na-title-size': sizes.titleSize,
    '--na-motion': sizes.motion,

    '--na-surface-raised': c.surface,
    '--na-surface-soft': c.bg,
    '--na-surface-code': mode === 'dark' ? c.bg : c.highlight,
    '--na-sidebar-bg': c.surface,
    '--na-sidebar-hover': soft(c.accent, 8),
    '--na-sidebar-search-bg': c.bg,
    '--na-shortcut-bg': c.highlight,
    '--na-primary-soft': soft(c.accent, 13),
    '--na-info-text': c.accent,
    '--na-step-inactive-bg': c.highlight,
    '--na-step-inactive-text': c.textMuted,
  }
}

export function applyCssVariables(target: Pick<CSSStyleDeclaration, 'setProperty'>, mode: ThemeMode): void {
  for (const [name, value] of Object.entries(cssVariables(mode))) target.setProperty(name, value)
}
