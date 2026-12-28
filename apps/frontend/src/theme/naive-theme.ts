import type { GlobalThemeOverrides } from 'naive-ui'
import { brandAccentOverrides } from './brand-accent'
import { colors, fontFamily, sizes, type ThemeMode } from './design-tokens'

/** Component theme for the whole app, built only from design-tokens.ts. */
export function naiveThemeOverrides(mode: ThemeMode): GlobalThemeOverrides {
  const c = colors[mode]
  const field = mode === 'dark' ? c.bg : c.surface
  const accent = brandAccentOverrides(mode === 'dark')
  return {
    ...accent,
    common: {
      ...accent.common,
      fontFamily,
      borderRadius: sizes.radiusControl,
      borderRadiusSmall: '6px',
      bodyColor: c.bg,
      cardColor: c.surface,
      modalColor: c.surface,
      popoverColor: mode === 'dark' ? c.highlight : c.surface,
      tableColor: c.surface,
      tableHeaderColor: c.surface,
      borderColor: c.border,
      dividerColor: c.border,
      textColor1: c.textStrong,
      textColor2: c.text,
      textColor3: c.textMuted,
      placeholderColor: c.textSubtle,
      inputColor: field,
      inputColorDisabled: c.highlight,
      buttonColor2: c.highlight,
      buttonColor2Hover: c.border,
      buttonColor2Pressed: c.border,
      tagColor: c.highlight,
      infoColor: c.accent,
      infoColorHover: c.accentHover,
      infoColorPressed: c.accentPressed,
      infoColorSuppl: c.accent,
      successColor: c.success,
      successColorSuppl: c.success,
      warningColor: c.warning,
      warningColorSuppl: c.warning,
      errorColor: c.danger,
      errorColorSuppl: c.danger,
    },
    Card: { borderRadius: sizes.radiusCard, titleFontWeight: '600' },
    Empty: { textColor: c.textMuted, iconColor: c.textSubtle },
    Input: { color: field, colorFocus: field, border: `1px solid ${c.borderStrong}` },
    InternalSelection: { color: field, colorActive: field, border: `1px solid ${c.borderStrong}` },
    DataTable: { thFontWeight: '500', thTextColor: c.textMuted },
  }
}
