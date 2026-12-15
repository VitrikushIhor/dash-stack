import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SidebarProvider } from '@/shared/ui/core/sidebar'
import { AppSidebar } from './app-sidebar'

vi.mock('next/navigation', () => ({
  usePathname: () => '/organizations',
}))
vi.mock('@/shared/lib/providers', () => ({
  useLayout: () => ({ collapsible: 'icon', variant: 'inset' }),
}))
vi.mock('@/entities/organization', () => ({
  useOrgSlug: () => 'acme',
}))
vi.mock('@/entities/user', () => ({
  useCurrentUser: () => ({
    data: {
      id: 'user-1',
      firstName: 'Olena',
      lastName: 'Koval',
      email: 'olena@example.test',
    },
  }),
}))
vi.mock('@/features/auth', () => ({
  useLogout: () => ({ handleLogout: vi.fn(), isPending: false }),
}))
vi.mock('@/features/study-vocab', () => ({
  GlobalDueCount: () => <span>5 due</span>,
}))

describe('AppSidebar', () => {
  it('should_render_the_account_menu_trigger_in_the_footer', () => {
    render(
      <SidebarProvider>
        <AppSidebar teamSwitcher={<div>Workspace switcher</div>} />
      </SidebarProvider>
    )

    const footer = document.querySelector('[data-sidebar="footer"]')
    if (!(footer instanceof HTMLElement)) throw new Error('Missing footer')

    expect(
      within(footer).getByRole('button', { name: /Olena Koval/ })
    ).toHaveTextContent('olena@example.test')
    expect(screen.getByText('Workspace switcher')).toBeInTheDocument()
  })

  it('should_render_study_workspace_and_account_groups', () => {
    render(
      <SidebarProvider>
        <AppSidebar />
      </SidebarProvider>
    )

    expect(screen.getByText('Study')).toBeInTheDocument()
    expect(screen.getByText('Workspace')).toBeInTheDocument()
    expect(screen.getByText('Account')).toBeInTheDocument()
  })
})
