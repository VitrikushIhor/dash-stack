import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLearningTestCatalog } from '@/entities/learning'
import { LearningTestCatalogPage } from './learning-test-catalog-page'

if (typeof window !== 'undefined') {
  window.HTMLElement.prototype.hasPointerCapture = vi.fn()
  window.HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.HTMLElement.prototype.setPointerCapture = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
}

const state = vi.hoisted(() => ({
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
        testId: string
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
  useLearningCatalogSearchParams: () => [state.params, state.setParams],
}))
vi.mock('@/entities/learning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/learning')>()),
  useLearningTestCatalog: vi.fn(() => state.query),
}))

describe('LearningTestCatalogPage', () => {
  beforeEach(() => {
    state.params = { search: '', englishLevel: null, sort: 'NEWEST', page: 1 }
    state.setParams.mockReset()
    state.setParams.mockResolvedValue(new URLSearchParams())
    state.query = {
      data: {
        items: [
          {
            testId: 'a/test',
            title: 'Everyday English',
            description: 'Practice useful phrases.',
            englishLevel: 'A2',
            publishedAt: '2026-12-01T00:00:00.000Z',
            pageOpenCount: 4,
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
    vi.mocked(useLearningTestCatalog).mockClear()
  })

  it('should_announce_the_test_catalog_while_loading', () => {
    state.query.data = null
    state.query.isPending = true
    render(<LearningTestCatalogPage />)
    expect(screen.getByLabelText('Loading tests')).toBeVisible()
  })

  it('should_render_public_test_cards_and_preserve_create_and_topics_links', () => {
    render(<LearningTestCatalogPage />)
    expect(screen.getByRole('heading', { name: 'Tests' })).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Everyday English' })
    ).toBeVisible()
    expect(screen.getByText('Practice useful phrases.')).toBeVisible()
    expect(screen.getByText('4 views')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open test' })).toHaveAttribute(
      'href',
      '/learning/tests/a%2Ftest'
    )
    expect(screen.getByRole('link', { name: 'Create a test' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Browse topics' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'My tests' })).toHaveAttribute(
      'href',
      '/learning/tests/mine'
    )
  })

  it('should_update_search_and_reset_pagination', async () => {
    const user = userEvent.setup()
    state.params.page = 3
    render(<LearningTestCatalogPage />)
    await user.type(
      screen.getByRole('searchbox', { name: 'Search tests' }),
      'everyday'
    )
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(state.setParams).toHaveBeenCalledWith({
      search: 'everyday',
      page: 1,
    })
  })

  it('should_update_level_and_sort_filters_and_reset_pagination', async () => {
    const user = userEvent.setup()
    state.params.page = 3
    render(<LearningTestCatalogPage />)
    await user.click(screen.getByRole('combobox', { name: 'English level' }))
    await user.click(screen.getByRole('option', { name: 'No level' }))
    await user.click(screen.getByRole('combobox', { name: 'Sort tests' }))
    await user.click(screen.getByRole('option', { name: 'Title' }))
    expect(state.setParams).toHaveBeenNthCalledWith(1, {
      englishLevel: 'NONE',
      page: 1,
    })
    expect(state.setParams).toHaveBeenNthCalledWith(2, {
      sort: 'TITLE',
      page: 1,
    })
  })

  it('should_offer_last_page_when_url_page_is_stale', async () => {
    const user = userEvent.setup()
    state.params.page = 99
    state.query.data = { items: [], totalCount: 21, page: 99, pageSize: 20 }
    render(<LearningTestCatalogPage />)
    expect(screen.getByText('No tests on this page')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Go to last page' }))
    expect(state.setParams).toHaveBeenCalledWith({ page: 2 })
  })

  it('should_offer_retry_when_catalog_request_fails', async () => {
    const user = userEvent.setup()
    state.query = {
      data: null,
      isPending: false,
      isError: true,
      error: new Error('Unavailable.'),
      refetch: vi.fn(),
    }
    render(<LearningTestCatalogPage />)
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(state.query.refetch).toHaveBeenCalledOnce()
  })
})
