import { render, screen } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { PALETTE_STORAGE_KEY, THEME_STORAGE_KEY } from '../data'
import { ThemeMenu } from './theme-menu'

describe('ThemeMenu', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    document.documentElement.removeAttribute('data-palette')
  })

  it('should list the themes and palettes with the current ones checked', async () => {
    await render(ThemeMenu)

    await userEvent.click(screen.getByRole('button', { name: 'Theme and palette' }))

    for (const name of ['Light', 'Dark', 'System', 'Blue', 'Indigo', 'Teal']) {
      expect(await screen.findByRole('menuitemradio', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(screen.getByRole('menuitemradio', { name: 'Blue' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  it('should switch to dark Teal and remember it', async () => {
    await render(ThemeMenu)

    await userEvent.click(screen.getByRole('button', { name: 'Theme and palette' }))
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Dark' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Teal' }))

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe('teal')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement).toHaveAttribute('data-palette', 'teal')
  })
})
