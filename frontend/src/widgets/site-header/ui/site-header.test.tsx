import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { type User } from '@/entities/user'
import { type SiteHeaderNavItem } from '../model/site-header.types'
import { SiteHeader } from './site-header'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/learning/tests',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/shared/ui/theme-switch', () => ({
  ThemeSwitch: () => <div>Theme switch</div>,
}))

const items: SiteHeaderNavItem[] = [
  {
    label: 'Tests',
    href: '/learning/tests',
    match: (pathname) => pathname.startsWith('/learning/tests'),
  },
  {
    label: 'Topics',
    href: '/learning/topics',
    match: (pathname) => pathname.startsWith('/learning/topics'),
  },
  {
    label: 'Mine',
    href: '/learning/tests/mine',
    match: () => false,
    requiresUser: true,
  },
]

function renderHeader(user: User | null) {
  return render(
    <SiteHeader
      brand={{ label: 'Dash Stack', href: '/learning' }}
      items={items}
      mobileMenuTitle='Learning'
      navLabel='Learning navigation'
      user={user}
    />
  )
}

describe('SiteHeader', () => {
  it('should_render_the_given_brand_nav_label_and_active_item_for_a_guest', () => {
    renderHeader(null)

    expect(screen.getByRole('link', { name: 'Dash Stack' })).toHaveAttribute(
      'href',
      '/learning'
    )
    expect(
      screen.getByRole('navigation', { name: 'Learning navigation' })
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tests' })).toHaveAttribute(
      'aria-current',
      'page'
    )
    expect(screen.getByRole('link', { name: 'Topics' })).not.toHaveAttribute(
      'aria-current'
    )
    expect(screen.queryByRole('link', { name: 'Mine' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
  })

  it('should_use_the_given_title_for_the_mobile_menu', async () => {
    renderHeader(null)

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))

    expect(
      screen.getByRole('navigation', { name: 'Learning mobile navigation' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Learning' })
    ).toBeInTheDocument()
  })
})
