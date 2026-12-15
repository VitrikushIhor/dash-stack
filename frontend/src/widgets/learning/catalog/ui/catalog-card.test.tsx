import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { type LearningCatalogItem } from '../model/learning-catalog-query'
import { CatalogCard } from './catalog-card'

const item: LearningCatalogItem = {
  id: 'test-1',
  title: 'Present perfect',
  description: 'Choose the right tense.',
  englishLevel: 'B1',
  pageOpenCount: 1240,
}

describe('CatalogCard', () => {
  it('should_link_the_title_and_the_open_button_to_the_detail_page', () => {
    render(<CatalogCard resource='tests' item={item} />)

    expect(
      screen.getByRole('link', { name: 'Present perfect' })
    ).toHaveAttribute('href', '/learning/tests/test-1')
    expect(screen.getByRole('link', { name: 'Open test' })).toHaveAttribute(
      'href',
      '/learning/tests/test-1'
    )
  })

  it('should_show_the_level_pill_in_its_band_and_the_view_count', () => {
    render(<CatalogCard resource='tests' item={item} />)

    expect(screen.getByText('B1')).toHaveClass('bg-primary/10')
    expect(screen.getByText(/views/)).toBeInTheDocument()
  })

  it('should_show_no_level_when_the_item_has_no_known_level', () => {
    render(
      <CatalogCard resource='topics' item={{ ...item, englishLevel: null }} />
    )

    expect(screen.getByText('No level')).toHaveClass('bg-muted')
    expect(screen.getByRole('link', { name: 'Open topic' })).toHaveAttribute(
      'href',
      '/learning/topics/test-1'
    )
  })

  it('should_clamp_the_description_to_three_lines', () => {
    render(<CatalogCard resource='tests' item={item} />)

    expect(screen.getByText('Choose the right tense.')).toHaveClass(
      'line-clamp-3'
    )
  })
})
