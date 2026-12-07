import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useCopyLearningTestToTopic } from '../api/mutations/use-copy-learning-test-to-topic-mutation'
import { useLearningTestCopySources } from '../api/queries/use-learning-test-copy-sources'
import { useLearningTopicDraft } from '../api/queries/use-learning-topic-draft'
import { LearningTestCopySourcePickerPage } from './learning-test-copy-source-picker-page'

const state = vi.hoisted(() => ({
  authState: {
    status: 'AUTHENTICATED' as string,
    user: { id: 'author-1' },
  },
  refetch: vi.fn(),
  filters: {
    search: '',
    englishLevel: null as string | null,
    sort: 'NEWEST',
    page: 1,
    sourceTestId: null as string | null,
    sourceSnapshot: null as string | null,
    sourceRevision: null as number | null,
  },
  setFilters: vi.fn(),
  query: {
    data: null as {
      items: {
        testId: string
        snapshot: string
        revision: number
        title: string
        description: string
        englishLevel: string | null
        isOwnedByActor: boolean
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

vi.mock('../model/use-learning-test-copy-source-search-params', () => ({
  useLearningTestCopySourceSearchParams: () => [
    state.filters,
    state.setFilters,
  ],
}))

vi.mock('../api/queries/use-learning-test-copy-sources', () => ({
  useLearningTestCopySources: vi.fn(() => state.query),
}))

vi.mock('../api/queries/use-learning-topic-draft', () => ({
  useLearningTopicDraft: vi.fn(),
}))

vi.mock('../api/mutations/use-copy-learning-test-to-topic-mutation', () => ({
  useCopyLearningTestToTopic: vi.fn(() => ({
    mutateAsync: vi.fn().mockResolvedValue({
      topicId: 'topic-1',
      testId: 'copied-test',
      revision: 5,
    }),
    isPending: false,
  })),
}))

vi.mock('next/navigation', () => ({
  useParams: () => ({ topicId: 'topic-1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

vi.mock('./topic-authoring-start-page', () => ({
  TopicAuthoringStartPage: vi.fn(() => <div>Create topic screen</div>),
}))

describe('LearningTestCopySourcePickerPage', () => {
  beforeEach(() => {
    vi.mocked(useLearningTopicDraft).mockReset()
    vi.mocked(useLearningTopicDraft).mockImplementation(
      () =>
        ({
          data: {
            topicId: 'topic-1',
            revision: 4,
            accessRevision: 0,
            content: { title: 'My lesson' },
            exercises: [
              {
                testId: 'existing-exercise',
                title: 'Already added',
                draftPosition: 0,
                publishedPosition: null,
              },
            ],
          },
          isPending: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        }) as unknown as ReturnType<typeof useLearningTopicDraft>
    )
    state.authState = {
      status: AUTH_STATE_STATUS.AUTHENTICATED,
      user: { id: 'author-1' },
    }
    state.filters = {
      search: '',
      englishLevel: null,
      sort: 'NEWEST',
      page: 1,
      sourceTestId: null,
      sourceSnapshot: null,
      sourceRevision: null,
    }
    state.setFilters.mockReset()
    state.setFilters.mockResolvedValue(new URLSearchParams())
    state.query = {
      data: {
        items: [
          {
            testId: 'owned-test',
            snapshot: 'DRAFT',
            revision: 3,
            title: 'My draft',
            description: 'Owner draft content',
            englishLevel: 'B1',
            isOwnedByActor: true,
          },
          {
            testId: 'public-test',
            snapshot: 'PUBLISHED',
            revision: 2,
            title: 'Shared public test',
            description: 'Published source',
            englishLevel: null,
            isOwnedByActor: false,
          },
        ],
        totalCount: 2,
        page: 1,
        pageSize: 20,
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }
    vi.mocked(useCurrentUserState).mockClear()
    vi.mocked(useLearningTestCopySources).mockClear()
  })

  it('should_require_sign_in_before_loading_copy_sources', () => {
    state.authState = {
      status: AUTH_STATE_STATUS.GUEST,
      user: { id: 'author-1' },
    }
    render(<LearningTestCopySourcePickerPage />)

    expect(screen.getByRole('heading', { name: 'Add exercises' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in'
    )
    expect(useLearningTestCopySources).not.toHaveBeenCalled()
  })

  it('should_select_a_snapshot_and_copy_it_with_current_revisions', async () => {
    const user = userEvent.setup()
    render(<LearningTestCopySourcePickerPage />)

    expect(screen.getByRole('heading', { name: 'My draft' })).toBeVisible()
    expect(screen.getByText('Your draft')).toBeVisible()
    expect(screen.getByText('Public test')).toBeVisible()
    expect(screen.queryByText('Published version')).not.toBeInTheDocument()

    await user.click(
      screen.getAllByRole('button', { name: 'Select version' })[0]!
    )
    expect(state.setFilters).toHaveBeenCalledWith({
      sourceTestId: 'owned-test',
      sourceSnapshot: 'DRAFT',
      sourceRevision: 3,
    })
    state.filters.sourceTestId = 'owned-test'
    state.filters.sourceSnapshot = 'DRAFT'
    state.filters.sourceRevision = 3
    render(<LearningTestCopySourcePickerPage />)
    await user.click(
      screen.getByRole('button', { name: 'Add selected source' })
    )
    const mutation = vi.mocked(useCopyLearningTestToTopic).mock.results.at(-1)
    expect(mutation?.value.mutateAsync).toHaveBeenCalledWith({
      topicId: 'topic-1',
      sourceTestId: 'owned-test',
      sourceSnapshot: 'DRAFT',
      expectedSourceRevision: 3,
      expectedTopicRevision: 4,
      operationId: expect.any(String),
    })
    expect(useLearningTestCopySources).toHaveBeenCalledWith('author-1', {
      search: '',
      englishLevel: null,
      sort: 'NEWEST',
      page: 1,
    })
  })

  it('should_wait_for_topic_draft_before_rendering_copy_sources', () => {
    vi.mocked(useLearningTopicDraft).mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useLearningTopicDraft>)
    render(<LearningTestCopySourcePickerPage />)

    expect(screen.getByLabelText('Loading topic draft')).toBeVisible()
  })

  it('should_show_the_destination_topic_and_existing_exercise_order', () => {
    render(<LearningTestCopySourcePickerPage />)

    expect(
      screen.getByRole('heading', { name: 'Add exercises to My lesson' })
    ).toBeVisible()
    expect(screen.getByText('Already added')).toBeVisible()
  })

  it('should_apply_search_filters_and_pagination_through_the_url', async () => {
    const user = userEvent.setup()
    render(<LearningTestCopySourcePickerPage />)

    await user.type(
      screen.getByRole('searchbox', { name: 'Search tests' }),
      'grammar'
    )
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(state.setFilters).toHaveBeenCalledWith({
      search: 'grammar',
      page: 1,
    })
  })

  it('should_advance_to_the_next_page_when_more_sources_exist', async () => {
    const user = userEvent.setup()
    state.query.data = {
      items: [
        {
          testId: 'owned-test',
          snapshot: 'DRAFT',
          revision: 3,
          title: 'My draft',
          description: 'Owner draft content',
          englishLevel: 'B1',
          isOwnedByActor: true,
        },
      ],
      totalCount: 21,
      page: 1,
      pageSize: 20,
    }
    render(<LearningTestCopySourcePickerPage />)

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(state.setFilters).toHaveBeenCalledWith({ page: 2 })
  })

  it('should_offer_the_last_page_for_a_stale_page_url', async () => {
    const user = userEvent.setup()
    state.filters.page = 9
    state.query.data = { items: [], totalCount: 21, page: 9, pageSize: 20 }
    render(<LearningTestCopySourcePickerPage />)

    expect(screen.getByText('No tests on this page')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Go to last page' }))
    expect(state.setFilters).toHaveBeenCalledWith({ page: 2 })
  })

  it('should_keep_a_selected_source_summary_when_filters_hide_its_card', () => {
    state.filters.sourceTestId = 'older-source'
    state.filters.sourceSnapshot = 'PUBLISHED'
    state.filters.sourceRevision = 5
    render(<LearningTestCopySourcePickerPage />)

    expect(
      screen.getByRole('region', { name: 'Selected test source' })
    ).toHaveTextContent('older-source')
    expect(screen.getByText(/PUBLISHED/)).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Add selected source' })
    ).toBeEnabled()
  })
})
