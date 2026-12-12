import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLearningTopicCatalog } from '@/entities/learning'
import { LearningTopicCatalogPage } from './learning-topic-catalog-page'

if (typeof window !== 'undefined') {
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.setPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
}

const topicCatalogState = vi.hoisted(() => ({
  params: {
    search: '',
    englishLevel: null as string | null,
    sort: 'NEWEST',
    page: 1,
  },
  setParams: vi.fn(),
  query: {
    data: null as {
      items: {
        topicId: string
        title: string
        description: string
        englishLevel: string | null
        publishedAt: string
        pageOpenCount: number
      }[]
      totalCount: number
      page: number
      pageSize: number
    } | null,
    isPending: true,
    isError: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
}))

vi.mock('@/features/learning/catalog-filters', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/features/learning/catalog-filters')
  >()),
  useLearningCatalogSearchParams: () => [
    topicCatalogState.params,
    topicCatalogState.setParams,
  ],
}))

vi.mock('@/entities/learning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/learning')>()),
  useLearningTopicCatalog: vi.fn(() => topicCatalogState.query),
}))

describe('LearningTopicCatalogPage', () => {
  beforeEach(() => {
    topicCatalogState.params = {
      search: '',
      englishLevel: null,
      sort: 'NEWEST',
      page: 1,
    }
    topicCatalogState.setParams.mockReset()
    topicCatalogState.setParams.mockResolvedValue(new URLSearchParams())
    topicCatalogState.query = {
      data: {
        items: [
          {
            topicId: 'future-forms',
            title: 'Future forms',
            description: 'Learn predictions and plans.',
            englishLevel: 'B1',
            publishedAt: '2026-12-01T00:00:00.000Z',
            pageOpenCount: 12,
          },
        ],
        totalCount: 21,
        page: 1,
        pageSize: 20,
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }
    vi.mocked(useLearningTopicCatalog).mockClear()
  })

  it('should_render_public_topic_cards_and_their_open_links', () => {
    render(<LearningTopicCatalogPage />)

    expect(screen.getByRole('heading', { name: 'Topics' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Future forms' })).toBeVisible()
    expect(screen.getByText('Learn predictions and plans.')).toBeVisible()
    expect(screen.getByText('B1')).toBeVisible()
    expect(screen.getByText('12 views')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open topic' })).toHaveAttribute(
      'href',
      '/learning/topics/future-forms'
    )
  })

  it('should_update_search_and_reset_pagination', async () => {
    const user = userEvent.setup()
    topicCatalogState.params.page = 3
    render(<LearningTopicCatalogPage />)

    await user.type(
      screen.getByRole('searchbox', { name: 'Search topics' }),
      'future'
    )
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(topicCatalogState.setParams).toHaveBeenCalledWith({
      search: 'future',
      page: 1,
    })
  })

  it('should_update_level_and_sort_filters_and_reset_pagination', async () => {
    const user = userEvent.setup()
    topicCatalogState.params.page = 3
    render(<LearningTopicCatalogPage />)

    await user.click(screen.getByRole('combobox', { name: 'English level' }))
    await user.click(screen.getByRole('option', { name: 'No level' }))
    await user.click(screen.getByRole('combobox', { name: 'Sort topics' }))
    await user.click(screen.getByRole('option', { name: 'Title' }))

    expect(topicCatalogState.setParams).toHaveBeenNthCalledWith(1, {
      englishLevel: 'NONE',
      page: 1,
    })
    expect(topicCatalogState.setParams).toHaveBeenNthCalledWith(2, {
      sort: 'TITLE',
      page: 1,
    })
  })

  it('should_disable_pagination_at_the_first_page_and_advance_to_the_next_page', async () => {
    const user = userEvent.setup()
    render(<LearningTopicCatalogPage />)

    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Next page' }))

    expect(topicCatalogState.setParams).toHaveBeenCalledWith({ page: 2 })
  })

  it('should_clamp_invalid_url_page_numbers_before_loading_and_rendering', () => {
    topicCatalogState.params.page = -4
    render(<LearningTopicCatalogPage />)

    expect(useLearningTopicCatalog).toHaveBeenCalledWith({
      search: '',
      englishLevel: null,
      sort: 'NEWEST',
      page: 1,
    })
    expect(screen.getByText('Page 1 of 2')).toBeVisible()
  })

  it('should_show_an_empty_state_when_no_topics_match', () => {
    topicCatalogState.query.data = {
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 20,
    }
    render(<LearningTopicCatalogPage />)

    expect(screen.getByText('No topics found')).toBeVisible()
  })

  it('should_offer_the_last_available_page_for_stale_positive_page_numbers', async () => {
    const user = userEvent.setup()
    topicCatalogState.params.page = 99
    topicCatalogState.query.data = {
      items: [],
      totalCount: 21,
      page: 99,
      pageSize: 20,
    }
    render(<LearningTopicCatalogPage />)

    expect(screen.getByText('No topics on this page')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Go to last page' }))

    expect(topicCatalogState.setParams).toHaveBeenCalledWith({ page: 2 })
  })

  it('should_offer_retry_when_the_catalog_request_fails', async () => {
    const user = userEvent.setup()
    topicCatalogState.query = {
      data: null,
      isPending: false,
      isError: true,
      error: new Error('Catalog is unavailable.'),
      refetch: vi.fn(),
    }
    render(<LearningTopicCatalogPage />)

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(topicCatalogState.query.refetch).toHaveBeenCalledTimes(1)
  })
})
