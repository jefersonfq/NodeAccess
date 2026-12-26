import type { GlobalThemeOverrides } from 'naive-ui'

const WHITE = '#ffffff'
const FILL = { base: '#2f5cf5', hover: '#4a72f7', pressed: '#2449cc' }

/**
 * Brand blue for actions and selection. Green, amber and red stay reserved for state.
 * The dark theme uses a lighter tone for text and outlines; filled buttons keep the same blue.
 */
export function brandAccentOverrides(isDark: boolean): GlobalThemeOverrides {
  const accent = isDark
    ? { base: '#8ba4ff', hover: '#a5b8ff', pressed: '#6f8cf5' }
    : FILL
  return {
    common: {
      primaryColor: accent.base,
      primaryColorHover: accent.hover,
      primaryColorPressed: accent.pressed,
      primaryColorSuppl: accent.base,
    },
    Button: {
      colorPrimary: FILL.base,
      colorHoverPrimary: FILL.hover,
      colorPressedPrimary: FILL.pressed,
      colorFocusPrimary: FILL.hover,
      colorDisabledPrimary: FILL.base,
      borderPrimary: `1px solid ${FILL.base}`,
      borderHoverPrimary: `1px solid ${FILL.hover}`,
      borderPressedPrimary: `1px solid ${FILL.pressed}`,
      borderFocusPrimary: `1px solid ${FILL.hover}`,
      borderDisabledPrimary: `1px solid ${FILL.base}`,
      textColorPrimary: WHITE,
      textColorHoverPrimary: WHITE,
      textColorPressedPrimary: WHITE,
      textColorFocusPrimary: WHITE,
      textColorDisabledPrimary: WHITE,
    },
    Radio: {
      buttonColorActive: FILL.base,
      buttonTextColorActive: WHITE,
      buttonBorderColorActive: FILL.base,
    },
  }
}
