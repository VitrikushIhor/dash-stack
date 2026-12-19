import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { provideRouter, withComponentInputBinding } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { screen, within } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { routes } from './app.routes'
import { AccessStore } from './shell/data'
import type { PlatformRole } from './shell/model'

type RoleCase = {
  role: PlatformRole
  badge: string
  visible: readonly string[]
  hidden: readonly string[]
}

const ROLE_CASES: readonly RoleCase[] = [
  {
    role: 'MODERATOR',
    badge: 'Moderator',
    visible: ['Find content'],
    hidden: ['Resolve case', 'Permanent deletion', 'Platform roles', 'Audit log'],
  },
  {
    role: 'SENIOR_MODERATOR',
    badge: 'Senior moderator',
    visible: ['Find content', 'Resolve case'],
    hidden: ['Permanent deletion', 'Platform roles', 'Audit log'],
  },
  {
    role: 'PLATFORM_ADMIN',
    badge: 'Platform administrator',
    visible: ['Find content', 'Resolve case', 'Permanent deletion', 'Platform roles', 'Audit log'],
    hidden: [],
  },
]

async function openConsole(role: PlatformRole | null, url: string): Promise<RouterTestingHarness> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  })
  TestBed.inject(AccessStore).setRole(role)
  const harness = await RouterTestingHarness.create()
  await harness.navigateByUrl(url)
  return harness
}

function mainNavigation(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Main' })
}

function breadcrumb(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Breadcrumb' })
}

describe('Console shell', () => {
  describe('sidebar navigation per role', () => {
    it.each(ROLE_CASES)(
      'should show only the items a $role can open',
      async ({ role, visible, hidden }) => {
        await openConsole(role, '/')
        const nav = within(mainNavigation())

        expect(nav.getAllByRole('link').map((link) => link.textContent?.trim())).toEqual(visible)
        for (const label of hidden) {
          expect(nav.queryByRole('link', { name: label })).not.toBeInTheDocument()
        }
      }
    )

    it.each(ROLE_CASES)('should show the $badge badge in the footer', async ({ role, badge }) => {
      await openConsole(role, '/')

      expect(screen.getByRole('button', { name: 'Account menu' })).toHaveTextContent(badge)
    })

    it('should drop a group with no visible items', async () => {
      await openConsole('MODERATOR', '/')
      const nav = within(mainNavigation())

      expect(nav.getByText('Content')).toBeInTheDocument()
      expect(nav.queryByText('Cases')).not.toBeInTheDocument()
      expect(nav.queryByText('Administration')).not.toBeInTheDocument()
    })

    it('should mark the current section with aria-current', async () => {
      await openConsole('PLATFORM_ADMIN', '/audit')
      const nav = within(mainNavigation())

      expect(nav.getByRole('link', { name: 'Audit log' })).toHaveAttribute('aria-current', 'page')
      expect(nav.getByRole('link', { name: 'Find content' })).not.toHaveAttribute('aria-current')
    })

    it('should keep Find content current on a review opened from it', async () => {
      await openConsole('MODERATOR', '/topics/topic-1')

      expect(within(mainNavigation()).getByRole('link', { name: 'Find content' })).toHaveAttribute(
        'aria-current',
        'page'
      )
    })

    it('should offer Sign out in the account menu', async () => {
      await openConsole('MODERATOR', '/')

      await userEvent.click(screen.getByRole('button', { name: 'Account menu' }))

      expect(await screen.findByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument()
    })
  })

  describe('breadcrumb', () => {
    it('should show the trail of a nested route with the last crumb as the current page', async () => {
      await openConsole('SENIOR_MODERATOR', '/tests/test-1/lineage')
      const trail = within(breadcrumb())

      expect(trail.getByRole('link', { name: 'Find content' })).toHaveAttribute('href', '/')
      expect(trail.getByRole('link', { name: 'Test review' })).toHaveAttribute(
        'href',
        '/tests/test-1'
      )
      expect(trail.getByText('Lineage block')).toHaveAttribute('aria-current', 'page')
      expect(breadcrumb()).toHaveTextContent(/^Find content\s*Test review\s*Lineage block$/)
    })

    it('should show a single current crumb on a top-level page', async () => {
      await openConsole('PLATFORM_ADMIN', '/roles')
      const trail = within(breadcrumb())

      const [current, ...rest] = trail.getAllByRole('link')

      expect(rest).toHaveLength(0)
      expect(current).toHaveTextContent('Platform roles')
      expect(current).toHaveAttribute('aria-current', 'page')
      expect(current).not.toHaveAttribute('href')
    })
  })

  describe('header', () => {
    it('should have a sidebar toggle and the theme and palette control', async () => {
      await openConsole('MODERATOR', '/')

      expect(screen.getByRole('button', { name: 'Toggle sidebar' })).toHaveAttribute(
        'aria-expanded',
        'true'
      )
      expect(screen.getByRole('button', { name: 'Theme and palette' })).toBeInTheDocument()
    })

    it('should collapse the sidebar from the toggle', async () => {
      await openConsole('MODERATOR', '/')
      const toggle = screen.getByRole('button', { name: 'Toggle sidebar' })

      await userEvent.click(toggle)

      expect(toggle).toHaveAttribute('aria-expanded', 'false')
    })
  })

  describe('skip link', () => {
    it('should be the first stop and move focus to the main landmark', async () => {
      await openConsole('MODERATOR', '/')
      const user = userEvent.setup()

      await user.tab()
      const skip = screen.getByRole('link', { name: 'Skip to main content' })
      expect(skip).toHaveFocus()
      await user.keyboard('{Enter}')

      expect(screen.getByRole('main')).toHaveFocus()
    })
  })
})
