import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { describe, expect, it, vi } from 'vitest'
import { LearningApiError, type LearningTopicDraft } from '@/entities/learning'
import { AUTH_STATE_STATUS } from '@/entities/user'
import { useLearningTopicEditorPage } from '@/features/learning/edit-topic'
import { LearningTopicEditor } from './learning-topic-editor'

vi.mock('@/features/learning/edit-topic', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/learning/edit-topic')>()),
  useLearningTopicEditorPage: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const draft: LearningTopicDraft = {
  topicId: 'topic-1',
  revision: 1,
  accessRevision: 1,
  visibility: 'PRIVATE' as const,
  content: {
    schemaVersion: 1,
    title: 'Private topic title',
    description: '',
    englishLevel: null,
    materials: { schemaVersion: 1, type: 'doc', content: [] },
  },
  exercises: [],
}

describe('LearningTopicEditor', () => {
  it('should_not_render_a_cached_topic_draft_after_an_access_denial', () => {
    vi.mocked(useLearningTopicEditorPage).mockReturnValue({
      authState: {
        status: AUTH_STATE_STATUS.AUTHENTICATED,
        user: { id: 'author-1' },
      } as ReturnType<typeof useLearningTopicEditorPage>['authState'],
      actorId: 'author-1',
      draft,
      isLoading: false,
      error: new LearningApiError('Learning topic is restricted', 'FORBIDDEN'),
      loadLatest: async () => draft,
      retry: vi.fn(),
      retrySession: vi.fn(),
    })

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })
    render(
      <NuqsTestingAdapter hasMemory>
        <QueryClientProvider client={queryClient}>
          <LearningTopicEditor topicId='topic-1' />
        </QueryClientProvider>
      </NuqsTestingAdapter>
    )

    expect(
      screen.getByRole('heading', { name: 'Topic draft unavailable' })
    ).toBeInTheDocument()
    expect(screen.queryByText('Private topic title')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('textbox', { name: 'Title' })
    ).not.toBeInTheDocument()
  })
})
