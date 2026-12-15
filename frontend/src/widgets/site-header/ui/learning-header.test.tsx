import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type User } from '@/entities/user'
import { LearningHeader } from './learning-header'

const navigation = vi.hoisted(() => ({ pathname: '/learning/tests' }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/features/auth', () => ({
  useLogout: () => ({ handleLogout: vi.fn(), isPending: false }),
}))
vi.mock('@/shared/ui/theme-switch', () => ({
  ThemeSwitch: () => <div>Theme switch</div>,
}))

const learner = {
  id: 'learner',
  firstName: 'Olena',
  lastName: 'Koval',
  email: 'olena@example.test',
} satisfies User

function getCurrentItems() {
  const nav = screen.getByRole('navigation', { name: 'Main navigation' })

  return within(nav)
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent)
}

describe('LearningHeader', () => {
  beforeEach(() => {
    navigation.pathname = '/learning/tests'
  })

  it('should_show_brand_nav_links_and_sign_in_to_a_guest', () => {
    render(<LearningHeader user={null} />)

    expect(screen.getByRole('link', { name: 'Dash Stack' })).toHaveAttribute(
      'href',
      '/learning/tests'
    )
    expect(screen.getByRole('link', { name: 'Decks' })).toHaveAttribute(
      'href',
      '/vocab/catalog'
    )
    expect(screen.getByRole('link', { name: 'Topics' })).toHaveAttribute(
      'href',
      '/learning/topics'
    )
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
    expect(screen.queryByRole('button', { name: /User menu/ })).toBeNull()
  })

  it('should_show_the_user_menu_with_the_first_name_to_a_signed_in_user', () => {
    render(<LearningHeader user={learner} />)

    expect(
      screen.getByRole('button', {
        name: 'User menu: Olena Koval, olena@example.test',
      })
    ).toHaveTextContent('Olena')
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
  })

  it.each([
    ['/learning/tests', 'Tests'],
    ['/learning/tests/mine', 'Tests'],
    ['/learning/results/attempt-1', 'Tests'],
    ['/learning/topics', 'Topics'],
    ['/learning/topics/topic-1/edit', 'Topics'],
    ['/vocab/catalog', 'Decks'],
    ['/vocab/decks/deck-1', 'Decks'],
  ])('should_mark_only_the_matching_item_active_on_%s', (pathname, label) => {
    navigation.pathname = pathname

    render(<LearningHeader user={null} />)

    expect(getCurrentItems()).toEqual([label])
  })
})
