import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getCookie, removeCookie, setCookie } from '@/shared/lib/cookies'
import { PaletteProvider, usePalette } from './palette-provider'
import {
  PALETTE_ATTRIBUTE,
  PALETTE_COOKIE_MAX_AGE,
  PALETTE_COOKIE_NAME,
  isPalette,
} from './palette-utils'

vi.mock('@/shared/lib/cookies', () => ({
  getCookie: vi.fn(),
  setCookie: vi.fn(),
  removeCookie: vi.fn(),
}))

function TestComponent() {
  const { palette, setPalette, resetPalette } = usePalette()

  return (
    <div>
      <span data-testid='palette'>{palette}</span>
      <button onClick={() => setPalette('indigo')}>Indigo</button>
      <button onClick={() => setPalette('blue')}>Blue</button>
      <button onClick={resetPalette}>Reset</button>
    </div>
  )
}

function renderProvider() {
  return render(
    <PaletteProvider>
      <TestComponent />
    </PaletteProvider>
  )
}

describe('PaletteProvider & usePalette', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    document.documentElement.removeAttribute(PALETTE_ATTRIBUTE)
  })

  it('defaults to blue without cookie or attribute', () => {
    vi.mocked(getCookie).mockReturnValue(undefined)
    renderProvider()

    expect(screen.getByTestId('palette')).toHaveTextContent('blue')
    expect(document.documentElement.hasAttribute(PALETTE_ATTRIBUTE)).toBe(false)
  })

  it('reads the palette set by the anti-FOUC script', () => {
    document.documentElement.setAttribute(PALETTE_ATTRIBUTE, 'teal')
    renderProvider()

    expect(screen.getByTestId('palette')).toHaveTextContent('teal')
  })

  it('falls back to the cookie and ignores unknown values', () => {
    vi.mocked(getCookie).mockReturnValue('pink')
    renderProvider()

    expect(screen.getByTestId('palette')).toHaveTextContent('blue')
  })

  it('applies, persists and resets the palette', async () => {
    const user = userEvent.setup()
    renderProvider()

    await user.click(screen.getByRole('button', { name: 'Indigo' }))
    expect(screen.getByTestId('palette')).toHaveTextContent('indigo')
    expect(document.documentElement.getAttribute(PALETTE_ATTRIBUTE)).toBe(
      'indigo'
    )
    expect(setCookie).toHaveBeenCalledWith(
      PALETTE_COOKIE_NAME,
      'indigo',
      PALETTE_COOKIE_MAX_AGE
    )

    await user.click(screen.getByRole('button', { name: 'Blue' }))
    expect(document.documentElement.hasAttribute(PALETTE_ATTRIBUTE)).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByTestId('palette')).toHaveTextContent('blue')
    expect(removeCookie).toHaveBeenCalledWith(PALETTE_COOKIE_NAME)
  })

  it('throws outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(() => render(<TestComponent />)).toThrow(
      'usePalette must be used within a PaletteProvider'
    )
  })
})

describe('isPalette', () => {
  it.each(['blue', 'indigo', 'teal'])('accepts %s', (value) => {
    expect(isPalette(value)).toBe(true)
  })

  it.each([undefined, null, '', 'pink', 1])('rejects %s', (value) => {
    expect(isPalette(value)).toBe(false)
  })
})
