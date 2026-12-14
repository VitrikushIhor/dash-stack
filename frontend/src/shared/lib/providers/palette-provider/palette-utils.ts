import { COOKIE_CONFIG } from '@/shared/lib/cookie-config'

/**
 * Color palettes layered on top of the light/dark mode.
 * `blue` is the base palette from theme.css and sets no attribute;
 * the others are defined in shared/styles/palettes.css under
 * `:root[data-palette='…']`.
 */
export const palettes = ['blue', 'indigo', 'teal'] as const

export type Palette = (typeof palettes)[number]

export const DEFAULT_PALETTE: Palette = 'blue'

export const PALETTE_ATTRIBUTE = 'data-palette'
export const PALETTE_COOKIE_NAME = COOKIE_CONFIG.PALETTE.name
export const PALETTE_COOKIE_MAX_AGE = COOKIE_CONFIG.PALETTE.maxAge

export function isPalette(value: unknown): value is Palette {
  return (
    typeof value === 'string' && (palettes as readonly string[]).includes(value)
  )
}

/** Sets or clears the palette attribute on <html>. */
export function applyPalette(palette: Palette): void {
  const root = document.documentElement

  if (palette === DEFAULT_PALETTE) {
    root.removeAttribute(PALETTE_ATTRIBUTE)
  } else {
    root.setAttribute(PALETTE_ATTRIBUTE, palette)
  }
}
