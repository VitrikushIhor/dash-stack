import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  LearningCatalogFilters,
  LearningCatalogResults,
} from './learning-catalog-shared'

describe('LearningCatalogFilters', () => {
  it('should_expose_catalog_search_and_filter_controls', () => {
    render(
      <LearningCatalogFilters
        resource='tests'
        filters={{ search: '', englishLevel: null, sort: 'NEWEST' }}
        isSearchPending={false}
        levelOptions={[{ value: 'NONE', label: 'No level' }]}
        sortOptions={[{ value: 'NEWEST', label: 'Newest' }]}
        onSearchSubmit={(event) => event.preventDefault()}
        onEnglishLevelChange={vi.fn()}
        onSortChange={vi.fn()}
      />
    )

    expect(screen.getByLabelText('Search tests')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Search' })).toBeEnabled()
  })
})

describe('LearningCatalogResults', () => {
  it('should_render_encoded_resource_links_and_page_controls', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(
      <LearningCatalogResults
        resource='tests'
        currentPage={1}
        query={{
          data: {
            items: [
              {
                id: 'a/test',
                title: 'Everyday English',
                description: 'Practice useful phrases.',
                englishLevel: 'A2',
                pageOpenCount: 4,
              },
            ],
            totalCount: 21,
            pageSize: 20,
          },
          isPending: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        }}
        onRetry={vi.fn()}
        onResetFilters={vi.fn()}
        onGoToLastPage={vi.fn()}
        onPageChange={onPageChange}
      />
    )

    expect(screen.getByText('Practice useful phrases.')).toBeVisible()
    expect(screen.getByText('4 views')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open test' })).toHaveAttribute(
      'href',
      '/learning/tests/a%2Ftest'
    )
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('should_offer_recovery_for_a_stale_catalog_page', async () => {
    const user = userEvent.setup()
    const onGoToLastPage = vi.fn()
    render(
      <LearningCatalogResults
        resource='topics'
        currentPage={9}
        query={{
          data: { items: [], totalCount: 41, pageSize: 20 },
          isPending: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        }}
        onRetry={vi.fn()}
        onResetFilters={vi.fn()}
        onGoToLastPage={onGoToLastPage}
        onPageChange={vi.fn()}
      />
    )

    expect(screen.getByText('No topics on this page')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Go to last page' }))
    expect(onGoToLastPage).toHaveBeenCalledWith(3)
  })
})
