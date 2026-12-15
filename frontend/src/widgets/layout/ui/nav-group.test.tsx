import { render, screen } from '@testing-library/react'
import { Settings } from 'lucide-react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider } from '@/shared/ui/core/sidebar'
import { NavGroup } from './nav-group'
import { type NavGroup as NavGroupProps } from './types'

const navigation = vi.hoisted(() => ({ pathname: '/settings' }))

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
}))

const group: NavGroupProps = {
  title: 'Study',
  items: [
    { title: 'Settings', url: '/settings', icon: Settings },
    {
      title: 'Learning',
      icon: Settings,
      items: [
        { title: 'Tests', url: '/learning/tests' },
        { title: 'My tests', url: '/learning/tests/mine' },
      ],
    },
  ],
}

function renderGroup() {
  return render(
    <SidebarProvider>
      <NavGroup {...group} />
    </SidebarProvider>
  )
}

function getIconClass(name: string) {
  return screen
    .getByRole('button', { name })
    .querySelector('svg')
    ?.getAttribute('class')
}

describe('NavGroup', () => {
  beforeEach(() => {
    navigation.pathname = '/settings'
  })

  it('should_mark_the_active_link_with_aria_current_and_a_primary_icon', () => {
    renderGroup()

    const link = screen.getByRole('link', { name: 'Settings' })
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(link).toHaveAttribute('data-active', 'true')
    expect(link.querySelector('svg')).toHaveClass('text-sidebar-primary')
  })

  it('should_keep_a_collapsible_closed_when_none_of_its_links_is_active', () => {
    renderGroup()

    expect(screen.queryByRole('link', { name: 'Tests' })).toBeNull()
    expect(getIconClass('Learning')).not.toContain('text-sidebar-primary')
  })

  it('should_open_a_collapsible_and_tint_its_icon_when_a_child_is_active', () => {
    navigation.pathname = '/learning/tests/mine'

    renderGroup()

    expect(screen.getByRole('link', { name: 'My tests' })).toHaveAttribute(
      'aria-current',
      'page'
    )
    expect(screen.getByRole('link', { name: 'Tests' })).not.toHaveAttribute(
      'aria-current'
    )
    expect(getIconClass('Learning')).toContain('text-sidebar-primary')
  })
})
