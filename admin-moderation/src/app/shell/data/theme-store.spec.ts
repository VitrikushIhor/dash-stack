import { TestBed } from '@angular/core/testing'
import { PALETTE_STORAGE_KEY, THEME_STORAGE_KEY, ThemeStore } from './theme-store'

const root = document.documentElement

function createStore(): InstanceType<typeof ThemeStore> {
  const store = TestBed.inject(ThemeStore)
  TestBed.tick()
  return store
}

describe('ThemeStore', () => {
  beforeEach(() => {
    localStorage.clear()
    root.classList.remove('dark')
    root.removeAttribute('data-palette')
  })

  describe('defaults', () => {
    it('should follow the system theme with the Blue palette when nothing is stored', () => {
      const store = createStore()

      expect(store.mode()).toBe('system')
      expect(store.palette()).toBe('blue')
      expect(root).not.toHaveAttribute('data-palette')
    })

    it('should ignore stored values it does not know', () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'sepia')
      localStorage.setItem(PALETTE_STORAGE_KEY, 'orange')

      const store = createStore()

      expect(store.mode()).toBe('system')
      expect(store.palette()).toBe('blue')
    })
  })

  describe('persistence', () => {
    it('should restore and apply the stored theme and palette', () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'dark')
      localStorage.setItem(PALETTE_STORAGE_KEY, 'indigo')

      const store = createStore()

      expect(store.isDark()).toBe(true)
      expect(root).toHaveClass('dark')
      expect(root).toHaveAttribute('data-palette', 'indigo')
    })

    it('should store and apply a new theme', () => {
      const store = createStore()

      store.setMode('dark')
      TestBed.tick()

      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
      expect(root).toHaveClass('dark')

      store.setMode('light')
      TestBed.tick()

      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
      expect(root).not.toHaveClass('dark')
    })

    it('should store a palette and remove the attribute again for Blue', () => {
      const store = createStore()

      store.setPalette('teal')
      TestBed.tick()

      expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe('teal')
      expect(root).toHaveAttribute('data-palette', 'teal')

      store.setPalette('blue')
      TestBed.tick()

      expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe('blue')
      expect(root).not.toHaveAttribute('data-palette')
    })
  })
})
