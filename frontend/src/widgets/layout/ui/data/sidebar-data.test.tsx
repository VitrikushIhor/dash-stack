import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/shared/config'
import { SidebarProvider } from '@/shared/ui/core/sidebar'
import { NavGroup } from '../nav-group'
import { getSidebarData } from './sidebar-data'

const navigation = vi.hoisted(() => ({ pathname: '/organizations' }))

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
}))

function findGroup(title: string, slug?: string) {
  const group = getSidebarData(slug, <span>3 due</span>).navGroups.find(
    (candidate) => candidate.title === title
  )

  if (!group) throw new Error(`Missing sidebar group ${title}`)

  return group
}

function renderGroup(title: string, slug?: string, defaultOpen = true) {
  return render(
    <SidebarProvider defaultOpen={defaultOpen}>
      <NavGroup {...findGroup(title, slug)} />
    </SidebarProvider>
  )
}

describe('getSidebarData', () => {
  afterEach(() => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
  })

  it('should_list_study_workspace_and_account_groups_in_order', () => {
    expect(getSidebarData().navGroups.map((group) => group.title)).toEqual([
      'Study',
      'Workspace',
      'Account',
    ])
  })

  it('should_list_vocabulary_and_learning_as_study_collapsibles', () => {
    const study = findGroup('Study')

    expect(study.items.map((item) => item.title)).toEqual([
      'Vocabulary',
      'Learning',
    ])
  })

  it('should_add_partners_and_chat_to_study_when_chat_is_on', () => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true

    renderGroup('Study')

    expect(screen.getByRole('link', { name: 'Partners' })).toHaveAttribute(
      'href',
      '/partners'
    )
    expect(screen.getByRole('link', { name: 'Chat' })).toHaveAttribute(
      'href',
      '/chat'
    )
  })

  it('should_hide_tasks_and_calendar_without_an_organization_slug', () => {
    expect(findGroup('Workspace').items.map((item) => item.title)).toEqual([
      'Organizations',
    ])
  })

  it('should_show_tasks_and_calendar_with_an_organization_slug', () => {
    expect(findGroup('Workspace', 'acme').items.map((i) => i.title)).toEqual([
      'Organizations',
      'Tasks',
      'Calendar',
    ])
  })

  it('should_not_include_the_demo_auth_pages', () => {
    const titles = getSidebarData().navGroups.map((group) => group.title)

    expect(titles).not.toContain('Pages')
    expect(titles).not.toContain('Other')
  })
})

describe('NavGroup with study data', () => {
  beforeEach(() => {
    navigation.pathname = '/organizations'
  })

  it('should_show_learning_links_when_a_learning_page_is_open', () => {
    navigation.pathname = '/learning/tests/mine'

    renderGroup('Study')

    const learning = screen.getByRole('link', { name: 'My tests' })
    expect(learning).toHaveAttribute('href', '/learning/tests/mine')
    expect(screen.getByRole('link', { name: 'Tests' })).toHaveAttribute(
      'href',
      '/learning/tests'
    )
    expect(screen.getByRole('link', { name: 'Topics' })).toHaveAttribute(
      'href',
      '/learning/topics'
    )
    expect(screen.getByRole('link', { name: 'My topics' })).toHaveAttribute(
      'href',
      '/learning/topics/mine'
    )
  })

  it('should_show_the_due_badge_on_my_decks_and_the_create_deck_link', () => {
    navigation.pathname = '/vocab/decks'

    renderGroup('Study')

    const myDecks = screen.getByRole('link', { name: /My Decks/ })
    expect(within(myDecks).getByText('3 due')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create deck' })).toHaveAttribute(
      'href',
      '/vocab/decks?create-deck=true'
    )
    expect(screen.getByRole('link', { name: 'Catalog' })).toHaveAttribute(
      'href',
      '/vocab/catalog'
    )
  })

  it('should_show_the_due_badge_in_the_icon_mode_dropdown', async () => {
    renderGroup('Study', undefined, false)

    await userEvent.click(screen.getByRole('button', { name: 'Vocabulary' }))

    const myDecks = await screen.findByRole('menuitem', { name: /My Decks/ })
    expect(within(myDecks).getByText('3 due')).toBeInTheDocument()
  })
})
