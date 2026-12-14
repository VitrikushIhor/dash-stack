'use client'

import {
  type PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import { getCookie, removeCookie, setCookie } from '@/shared/lib/cookies'
import {
  DEFAULT_PALETTE,
  PALETTE_ATTRIBUTE,
  PALETTE_COOKIE_MAX_AGE,
  PALETTE_COOKIE_NAME,
  type Palette,
  applyPalette,
  isPalette,
} from './palette-utils'

type PaletteContextValue = {
  palette: Palette
  defaultPalette: Palette
  setPalette: (palette: Palette) => void
  resetPalette: () => void
}

const PaletteContext = createContext<PaletteContextValue | null>(null)

function getInitialPalette(): Palette {
  if (typeof document === 'undefined') {
    return DEFAULT_PALETTE
  }

  const attr = document.documentElement.getAttribute(PALETTE_ATTRIBUTE)

  if (isPalette(attr)) {
    return attr
  }

  const saved = getCookie(PALETTE_COOKIE_NAME)

  return isPalette(saved) ? saved : DEFAULT_PALETTE
}

export function PaletteProvider({ children }: PropsWithChildren) {
  const [palette, setPaletteState] = useState<Palette>(getInitialPalette)

  const setPalette = useCallback((next: Palette) => {
    setPaletteState(next)
    applyPalette(next)
    setCookie(PALETTE_COOKIE_NAME, next, PALETTE_COOKIE_MAX_AGE)
  }, [])

  const resetPalette = useCallback(() => {
    setPaletteState(DEFAULT_PALETTE)
    applyPalette(DEFAULT_PALETTE)
    removeCookie(PALETTE_COOKIE_NAME)
  }, [])

  const value = useMemo<PaletteContextValue>(
    () => ({
      palette,
      defaultPalette: DEFAULT_PALETTE,
      setPalette,
      resetPalette,
    }),
    [palette, resetPalette, setPalette]
  )

  return (
    <PaletteContext.Provider value={value}>{children}</PaletteContext.Provider>
  )
}

export function usePalette(): PaletteContextValue {
  const context = useContext(PaletteContext)

  if (!context) {
    throw new Error('usePalette must be used within a PaletteProvider')
  }

  return context
}
