import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { type OwnedLibraryItem } from '../model/owned-library-types'
import { OwnedLibraryCard } from './owned-library-card'

const published: OwnedLibraryItem = {
  title: 'Present perfect',
  description: 'Choose the right tense.',
  visibility: 'PUBLIC',
  publishedAt: '2026-12-01T10:00:00.000Z',
  englishLevel: 'B1',
  pageOpenCount: 3,
}

function renderCard(item: OwnedLibraryItem) {
  render(
    <OwnedLibraryCard
      item={item}
      untitledLabel='Untitled test'
      editHref='/learning/tests/test-1/edit'
      editLabel='Edit test'
    />
  )
}

describe('OwnedLibraryCard', () => {
  it('should_show_published_in_success_and_the_level_pill', () => {
    renderCard(published)

    expect(screen.getByText('Published')).toHaveClass('bg-success/10')
    expect(screen.getByText('B1')).toHaveClass('bg-primary/10')
    expect(screen.getByText('3 views')).toBeInTheDocument()
  })

  it('should_show_draft_in_warning_without_a_level_pill', () => {
    renderCard({ ...published, publishedAt: null, englishLevel: null })

    expect(screen.getByText('Draft')).toHaveClass('bg-warning/20')
    expect(screen.queryByText('No level')).toBeNull()
  })

  it('should_use_the_untitled_label_for_a_blank_title', () => {
    renderCard({ ...published, title: '  ' })

    expect(
      screen.getByRole('heading', { name: 'Untitled test' })
    ).toBeInTheDocument()
  })

  it('should_mark_unknown_visibility_as_unavailable_in_a_neutral_pill', () => {
    renderCard({ ...published, visibility: null })

    expect(screen.getByText('Visibility unavailable')).toHaveClass('bg-muted')
  })

  it('should_link_the_edit_button_to_the_editor', () => {
    renderCard(published)

    expect(screen.getByRole('link', { name: 'Edit test' })).toHaveAttribute(
      'href',
      '/learning/tests/test-1/edit'
    )
  })
})
