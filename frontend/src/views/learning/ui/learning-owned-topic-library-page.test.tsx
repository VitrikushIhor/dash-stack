import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useLearningOwnedTopicLibrary } from '../api/queries/use-learning-owned-topic-library'
import { LearningOwnedTopicLibraryPage } from './learning-owned-topic-library-page'

const state = vi.hoisted(() => ({
  authState: {
    status: 'AUTHENTICATED' as string,
    user: { id: 'learner-1' },
  },
  refetchSession: vi.fn(),
  page: 1,
  setPage: vi.fn(),
  query: {
    data: null as {
      items: {
        topicId: string
        title: string
        description: string
        englishLevel: string | null
        visibility: string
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
    refetch: state.refetchSession,
  })),
}))

vi.mock('../model/use-learning-owned-library-search-params', () => ({
  useLearningOwnedLibrarySearchParams: () => [
    { page: state.page },
    state.setPage,
  ],
}))

vi.mock('../api/queries/use-learning-owned-topic-library', () => ({
  useLearningOwnedTopicLibrary: vi.fn(() => state.query),
}))

describe('LearningOwnedTopicLibraryPage', () => {
  beforeEach(() => {
    state.authState = {
      status: AUTH_STATE_STATUS.AUTHENTICATED,
      user: { id: 'learner-1' },
    }
    state.refetchSession.mockReset()
    state.page = 1
    state.setPage.mockReset()
    state.setPage.mockResolvedValue(new URLSearchParams())
    state.query = {
      data: {
        items: [
          {
            topicId: 'topic-1',
            title: 'My grammar topic',
            description: 'An overview of conditionals.',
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
    vi.mocked(useLearningOwnedTopicLibrary).mockClear()
  })

  it('should_require_sign_in_before_loading_the_topic_library', () => {
    state.authState = {
      status: AUTH_STATE_STATUS.GUEST,
      user: { id: 'learner-1' },
    }
    render(<LearningOwnedTopicLibraryPage />)

    expect(screen.getByRole('heading', { name: 'My topics' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
    expect(useLearningOwnedTopicLibrary).not.toHaveBeenCalled()
  })

  it('should_render_owned_topic_metadata_and_editor_links', () => {
    render(<LearningOwnedTopicLibraryPage />)

    expect(screen.getByRole('heading', { name: 'My topics' })).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'My grammar topic' })
    ).toBeVisible()
    expect(screen.getByText('An overview of conditionals.')).toBeVisible()
    expect(screen.getByText('Private')).toBeVisible()
    expect(screen.getByText('Draft')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Edit topic' })).toHaveAttribute(
      'href',
      '/learning/topics/topic-1/edit'
    )
    expect(useLearningOwnedTopicLibrary).toHaveBeenCalledWith('learner-1', 1)
  })

  it('should_offer_the_last_page_when_a_stale_url_points_past_the_library', async () => {
    const user = userEvent.setup()
    state.query.data = { items: [], totalCount: 21, page: 99, pageSize: 20 }
    state.page = 99
    render(<LearningOwnedTopicLibraryPage />)

    expect(screen.getByText('No topics on this page')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Go to last page' }))
    expect(state.setPage).toHaveBeenCalledWith({ page: 2 })
  })

  it('should_navigate_between_library_pages', async () => {
    const user = userEvent.setup()
    state.query.data = {
      items: [
        {
          topicId: 'topic-1',
          title: 'Grammar topic',
          description: '',
          englishLevel: null,
          visibility: 'PRIVATE',
          publishedAt: null,
          updatedAt: '2026-12-03T12:00:00.000Z',
          pageOpenCount: 0,
        },
      ],
      totalCount: 21,
      page: 1,
      pageSize: 20,
    }
    render(<LearningOwnedTopicLibraryPage />)

    expect(screen.getByText('Page 1 of 2')).toHaveAttribute(
      'aria-current',
      'page'
    )
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(state.setPage).toHaveBeenCalledWith({ page: 2 })
  })

  it('should_allow_retry_when_the_library_request_fails', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    state.query = {
      data: null,
      isPending: false,
      isError: true,
      error: new Error('The topic library is unavailable.'),
      refetch,
    }
    render(<LearningOwnedTopicLibraryPage />)

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refetch).toHaveBeenCalledOnce()
  })

  it('should_offer_topic_creation_when_the_library_is_empty', () => {
    state.query.data = { items: [], totalCount: 0, page: 1, pageSize: 20 }
    render(<LearningOwnedTopicLibraryPage />)

    expect(screen.getByText('No topics yet')).toBeVisible()
    expect(
      screen.getAllByRole('link', { name: 'Create a topic' })
    ).not.toHaveLength(0)
  })
})
