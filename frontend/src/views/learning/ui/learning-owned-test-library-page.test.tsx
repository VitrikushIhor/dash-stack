import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLearningOwnedTestLibrary } from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { LearningOwnedTestLibraryPage } from './learning-owned-test-library-page'

const state = vi.hoisted(() => ({
  authState: {
    status: 'AUTHENTICATED' as string,
    user: { id: 'learner-1' },
  },
  refetch: vi.fn(),
  page: 1,
  setPage: vi.fn(),
  query: {
    data: null as {
      items: {
        testId: string
        title: string
        description: string
        englishLevel: string | null
        visibility: string | null
        publishedAt: string | null
        updatedAt: string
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

vi.mock('@/entities/user', () => ({
  AUTH_STATE_STATUS: {
    LOADING: 'LOADING',
    ERROR: 'ERROR',
    AUTHENTICATED: 'AUTHENTICATED',
    GUEST: 'GUEST',
  },
  useCurrentUserState: vi.fn(() => ({
    authState: state.authState,
    refetch: state.refetch,
  })),
}))

vi.mock('@/features/learning/catalog-filters', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/features/learning/catalog-filters')
  >()),
  useLearningOwnedLibrarySearchParams: () => [
    { page: state.page },
    state.setPage,
  ],
}))

vi.mock('@/entities/learning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/learning')>()),
  useLearningOwnedTestLibrary: vi.fn(() => state.query),
}))

describe('LearningOwnedTestLibraryPage', () => {
  beforeEach(() => {
    state.authState = {
      status: AUTH_STATE_STATUS.AUTHENTICATED,
      user: { id: 'learner-1' },
    }
    state.refetch.mockReset()
    state.page = 1
    state.setPage.mockReset()
    state.setPage.mockResolvedValue(new URLSearchParams())
    state.query = {
      data: {
        items: [
          {
            testId: 'private-test',
            title: 'My private test',
            description: 'A saved draft.',
            englishLevel: 'B1',
            visibility: 'PRIVATE',
            publishedAt: null,
            updatedAt: '2026-12-03T12:00:00.000Z',
            pageOpenCount: 0,
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 20,
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }
    vi.mocked(useCurrentUserState).mockClear()
    vi.mocked(useLearningOwnedTestLibrary).mockClear()
  })

  it('should_require_sign_in_before_loading_the_owner_library', () => {
    state.authState = {
      status: AUTH_STATE_STATUS.GUEST,
      user: { id: 'learner-1' },
    }
    render(<LearningOwnedTestLibraryPage />)

    expect(screen.getByRole('heading', { name: 'My tests' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
    expect(useLearningOwnedTestLibrary).not.toHaveBeenCalled()
  })

  it('should_render_owned_test_metadata_and_editor_links', () => {
    render(<LearningOwnedTestLibraryPage />)

    expect(screen.getByRole('heading', { name: 'My tests' })).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'My private test' })
    ).toBeVisible()
    expect(screen.getByText('A saved draft.')).toBeVisible()
    expect(screen.getByText('Private')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Edit test' })).toHaveAttribute(
      'href',
      '/learning/tests/private-test/edit'
    )
    expect(useLearningOwnedTestLibrary).toHaveBeenCalledWith('learner-1', 1)
  })

  it('should_show_unknown_visibility_without_claiming_the_test_is_private', () => {
    const data = state.query.data
    if (!data) throw new Error('Expected owner library fixture')
    data.items[0]!.visibility = null
    render(<LearningOwnedTestLibraryPage />)

    expect(screen.getByText('Visibility unavailable')).toBeVisible()
    expect(screen.queryByText('Private')).not.toBeInTheDocument()
  })

  it('should_advance_pages_and_offer_last_page_for_stale_urls', async () => {
    const user = userEvent.setup()
    state.query.data = { items: [], totalCount: 21, page: 99, pageSize: 20 }
    state.page = 99
    render(<LearningOwnedTestLibraryPage />)

    expect(screen.getByText('No tests on this page')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Go to last page' }))
    expect(state.setPage).toHaveBeenCalledWith({ page: 2 })
  })

  it('should_allow_retry_when_the_library_request_fails', async () => {
    const user = userEvent.setup()
    state.query = {
      data: null,
      isPending: false,
      isError: true,
      error: new Error('The library is unavailable.'),
      refetch: vi.fn(),
    }
    render(<LearningOwnedTestLibraryPage />)

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(state.query.refetch).toHaveBeenCalledOnce()
  })
})
