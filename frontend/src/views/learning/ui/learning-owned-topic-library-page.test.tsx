import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ROUTES } from '@/shared/config'
import {
  type learningOwnedTopicLibraryApi,
  useLearningOwnedTopicLibrary,
} from '@/entities/learning'
import type * as UserEntity from '@/entities/user'
import { LearningOwnedTopicLibraryPage } from './learning-owned-topic-library-page'

type OwnedTopicPage = Awaited<
  ReturnType<typeof learningOwnedTopicLibraryApi.search>
>
type OwnedTopic = OwnedTopicPage['items'][number]
type LibraryQueryState = {
  data: OwnedTopicPage | undefined
  isPending: boolean
  isError: boolean
  error: Error | null
  refetch: () => Promise<unknown>
}

const ACTOR_ID = 'owner-7'

const draftTopic: OwnedTopic = {
  topicId: 'topic 1',
  title: 'My grammar topic',
  description: 'An overview of conditionals.',
  englishLevel: 'B1',
  visibility: 'PRIVATE',
  publishedAt: null,
  updatedAt: '2026-12-03T12:00:00.000Z',
  pageOpenCount: 0,
}

function libraryPage(
  items: OwnedTopic[],
  totalCount: number,
  page = 1
): OwnedTopicPage {
  return { items, totalCount, page, pageSize: 20 }
}

const mocks = vi.hoisted(() => ({
  signedIn: true,
  urlPage: 1,
  setPage: vi.fn(),
  library: undefined as LibraryQueryState | undefined,
}))

vi.mock('@/entities/user', async (importOriginal) => {
  const actual = await importOriginal<typeof UserEntity>()
  return {
    ...actual,
    useCurrentUserState: () => ({
      authState: mocks.signedIn
        ? {
            status: actual.AUTH_STATE_STATUS.AUTHENTICATED,
            user: { id: ACTOR_ID },
          }
        : { status: actual.AUTH_STATE_STATUS.GUEST },
      refetch: vi.fn(),
    }),
  }
})

vi.mock('@/features/learning/catalog-filters', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/features/learning/catalog-filters')
  >()),
  useLearningOwnedLibrarySearchParams: () => [
    { page: mocks.urlPage },
    mocks.setPage,
  ],
}))

vi.mock('@/entities/learning', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/learning')>()),
  useLearningOwnedTopicLibrary: vi.fn(() => mocks.library),
}))

function loadedLibrary(data: OwnedTopicPage): LibraryQueryState {
  return {
    data,
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }
}

describe('LearningOwnedTopicLibraryPage', () => {
  beforeEach(() => {
    mocks.signedIn = true
    mocks.urlPage = 1
    mocks.setPage.mockReset()
    mocks.setPage.mockResolvedValue(new URLSearchParams())
    mocks.library = loadedLibrary(libraryPage([draftTopic], 1))
    vi.mocked(useLearningOwnedTopicLibrary).mockClear()
  })

  describe('access', () => {
    it('should_require_sign_in_before_loading_the_topic_library', () => {
      mocks.signedIn = false
      render(<LearningOwnedTopicLibraryPage />)

      expect(screen.getByRole('heading', { name: 'My topics' })).toBeVisible()
      expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible()
      expect(useLearningOwnedTopicLibrary).not.toHaveBeenCalled()
    })
  })

  describe('library content', () => {
    it('should_render_owned_topic_metadata_and_an_encoded_editor_link', () => {
      render(<LearningOwnedTopicLibraryPage />)

      expect(
        screen.getByRole('heading', { name: 'My grammar topic' })
      ).toBeVisible()
      expect(screen.getByText('An overview of conditionals.')).toBeVisible()
      expect(screen.getByText('Private')).toBeVisible()
      expect(screen.getByText('Draft')).toBeVisible()
      expect(screen.getByRole('link', { name: 'Edit topic' })).toHaveAttribute(
        'href',
        ROUTES.learningTopicEdit(draftTopic.topicId)
      )
      expect(useLearningOwnedTopicLibrary).toHaveBeenCalledWith(ACTOR_ID, 1)
    })

    it('should_offer_topic_creation_when_the_library_is_empty', () => {
      mocks.library = loadedLibrary(libraryPage([], 0))
      render(<LearningOwnedTopicLibraryPage />)

      expect(screen.getByText('No topics yet')).toBeVisible()
      expect(
        screen.getAllByRole('link', { name: 'Create a topic' })
      ).not.toHaveLength(0)
    })
  })

  describe('pagination', () => {
    it('should_navigate_between_library_pages', async () => {
      const user = userEvent.setup()
      mocks.library = loadedLibrary(libraryPage([draftTopic], 21))
      render(<LearningOwnedTopicLibraryPage />)

      expect(screen.getByText('Page 1 of 2')).toHaveAttribute(
        'aria-current',
        'page'
      )
      await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(mocks.setPage).toHaveBeenCalledWith({ page: 2 })
    })

    it('should_offer_the_last_page_when_a_stale_url_points_past_the_library', async () => {
      const user = userEvent.setup()
      mocks.urlPage = 99
      mocks.library = loadedLibrary(libraryPage([], 21, 99))
      render(<LearningOwnedTopicLibraryPage />)

      expect(screen.getByText('No topics on this page')).toBeVisible()
      await user.click(screen.getByRole('button', { name: 'Go to last page' }))
      expect(mocks.setPage).toHaveBeenCalledWith({ page: 2 })
    })
  })

  describe('failure', () => {
    it('should_allow_retry_when_the_library_request_fails', async () => {
      const user = userEvent.setup()
      const refetch = vi.fn()
      mocks.library = {
        data: undefined,
        isPending: false,
        isError: true,
        error: new Error('The topic library is unavailable.'),
        refetch,
      }
      render(<LearningOwnedTopicLibraryPage />)

      expect(
        screen.getByText('The topic library is unavailable.')
      ).toBeVisible()
      await user.click(screen.getByRole('button', { name: 'Retry' }))
      expect(refetch).toHaveBeenCalledOnce()
    })
  })
})
