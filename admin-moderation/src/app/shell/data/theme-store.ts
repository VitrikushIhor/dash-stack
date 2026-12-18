import { DOCUMENT } from '@angular/common'
import { computed, effect, inject } from '@angular/core'
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals'
import {
  DEFAULT_PALETTE,
  DEFAULT_THEME_MODE,
  isPalette,
  isThemeMode,
  type Palette,
  type ThemeMode,
} from '../model'

export const THEME_STORAGE_KEY = 'am.theme'
export const PALETTE_STORAGE_KEY = 'am.palette'
const DARK_QUERY = '(prefers-color-scheme: dark)'

type ThemeState = { mode: ThemeMode; palette: Palette; systemDark: boolean }

function readStorage(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function writeStorage(storage: Storage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value)
  } catch {
    // Storage can be unavailable (private mode, quota); the choice then lasts for this tab only.
  }
}

/**
 * Light/dark/system mode and Blue/Indigo/Teal palette (ARCHITECTURE.md §8). Persisted to
 * `localStorage` and applied as `class="dark"` and `data-palette` on `<html>`, like the main app.
 */
export const ThemeStore = signalStore(
  { providedIn: 'root' },
  withState((): ThemeState => {
    const window = inject(DOCUMENT).defaultView
    const storage = window?.localStorage
    const mode = readStorage(storage, THEME_STORAGE_KEY)
    const palette = readStorage(storage, PALETTE_STORAGE_KEY)
    return {
      mode: isThemeMode(mode) ? mode : DEFAULT_THEME_MODE,
      palette: isPalette(palette) ? palette : DEFAULT_PALETTE,
      systemDark: window?.matchMedia?.(DARK_QUERY).matches ?? false,
    }
  }),
  withComputed(({ mode, systemDark }) => ({
    isDark: computed(() => mode() === 'dark' || (mode() === 'system' && systemDark())),
  })),
  withMethods((store) => {
    const storage = inject(DOCUMENT).defaultView?.localStorage
    return {
      setMode(mode: ThemeMode): void {
        patchState(store, { mode })
        writeStorage(storage, THEME_STORAGE_KEY, mode)
      },
      setPalette(palette: Palette): void {
        patchState(store, { palette })
        writeStorage(storage, PALETTE_STORAGE_KEY, palette)
      },
    }
  }),
  withHooks((store) => {
    const document = inject(DOCUMENT)
    const root = document.documentElement
    const query = document.defaultView?.matchMedia?.(DARK_QUERY)
    const onSystemChange = (event: MediaQueryListEvent) =>
      patchState(store, { systemDark: event.matches })

    return {
      onInit(): void {
        query?.addEventListener('change', onSystemChange)
        effect(() => {
          const dark = store.isDark()
          root.classList.toggle('dark', dark)
          root.style.colorScheme = dark ? 'dark' : 'light'
          const palette = store.palette()
          if (palette === DEFAULT_PALETTE) root.removeAttribute('data-palette')
          else root.setAttribute('data-palette', palette)
        })
      },
      onDestroy(): void {
        query?.removeEventListener('change', onSystemChange)
      },
    }
  })
)
