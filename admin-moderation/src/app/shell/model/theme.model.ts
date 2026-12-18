/** Same modes and palettes as the main app (`frontend` next-themes + PaletteProvider). */
export const THEME_MODES = ['light', 'dark', 'system'] as const
export type ThemeMode = (typeof THEME_MODES)[number]

export const PALETTES = ['blue', 'indigo', 'teal'] as const
export type Palette = (typeof PALETTES)[number]

export const DEFAULT_THEME_MODE: ThemeMode = 'system'
/** `blue` is the base palette of theme.css and sets no `data-palette` attribute. */
export const DEFAULT_PALETTE: Palette = 'blue'

export const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
}

export const PALETTE_LABELS: Record<Palette, string> = {
  blue: 'Blue',
  indigo: 'Indigo',
  teal: 'Teal',
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return THEME_MODES.some((mode) => mode === value)
}

export function isPalette(value: unknown): value is Palette {
  return PALETTES.some((palette) => palette === value)
}
