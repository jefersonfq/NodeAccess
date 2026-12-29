import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { accentFill, applyCssVariables, colors, cssVariables, type ThemeMode } from './design-tokens'
import { naiveThemeOverrides } from './naive-theme'

const modes: ThemeMode[] = ['dark', 'light']

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe('visual standard (NA-0234)', () => {
  it.each(modes)('keeps every text readable on every background in the %s theme', (mode) => {
    const c = colors[mode]
    for (const background of [c.bg, c.surface, c.highlight]) {
      for (const name of ['textStrong', 'text', 'textMuted', 'textSubtle', 'accent', 'success', 'warning', 'danger'] as const) {
        expect(contrast(c[name], background), `${name} on ${background}`).toBeGreaterThanOrEqual(4.5)
      }
    }
    expect(contrast(accentFill.text, accentFill.base)).toBeGreaterThanOrEqual(4.5)
  })

  it('defines the same names in both themes and applies them all', () => {
    expect(Object.keys(cssVariables('light'))).toEqual(Object.keys(cssVariables('dark')))
    const setProperty = vi.fn()
    applyCssVariables({ setProperty }, 'light')
    expect(setProperty).toHaveBeenCalledTimes(Object.keys(cssVariables('light')).length)
    expect(setProperty).toHaveBeenCalledWith('--na-bg', colors.light.bg)
  })

  it.each(modes)('builds the component theme only from the standard (%s)', (mode) => {
    const theme = naiveThemeOverrides(mode)
    expect(theme.common).toMatchObject({ primaryColor: colors[mode].accent, bodyColor: colors[mode].bg, cardColor: colors[mode].surface, errorColor: colors[mode].danger })
    expect(theme.Button?.colorPrimary).toBe(accentFill.base)
  })

  it('keeps the guide in step with the values', () => {
    const guide = readFileSync(resolve(__dirname, '../../../../docs/design/padrao-visual.md'), 'utf8')
    for (const mode of modes) for (const [name, value] of Object.entries(colors[mode])) {
      if (!/Hover|Pressed/.test(name)) expect(guide, `${mode}.${name}`).toContain(value)
    }
  })
})
