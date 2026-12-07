import { type PropsWithChildren, createElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { learningQueryKeys } from '../learning-query-keys'
import { topicAuthoringApi } from '../topic-authoring-api'
import { useRemoveLearningTopicExercise } from './use-remove-learning-topic-exercise-mutation'

vi.mock('../topic-authoring-api', () => ({
  topicAuthoringApi: {
    removeExercise: vi.fn(),
  },
}))

describe('useRemoveLearningTopicExercise', () => {
  beforeEach(() => {
    vi.mocked(topicAuthoringApi.removeExercise).mockResolvedValue({
      topicId: 'topic-1',
      testId: 'test-1',
      revision: 5,
      result: 'KEPT_PRIVATE',
    })
  })

  it('should_invalidate_topic_and_owner_test_queries_after_removal', async () => {
    const queryClient = new QueryClient()
    const invalidateQueries = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined)
    const wrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client: queryClient }, children)
    const { result } = renderHook(
      () => useRemoveLearningTopicExercise('author-1', 'topic-1'),
      { wrapper }
    )

    await act(async () => {
      await result.current.mutateAsync({
        topicId: 'topic-1',
        testId: 'test-1',
        expectedRevision: 4,
        choice: 'KEEP_PRIVATE',
        operationId: 'operation-1',
      })
    })

    expect(invalidateQueries).toHaveBeenCalledTimes(3)
    expect(invalidateQueries).toHaveBeenNthCalledWith(1, {
      queryKey: learningQueryKeys.topicDraft('author-1', 'topic-1'),
    })
    expect(invalidateQueries).toHaveBeenNthCalledWith(2, {
      queryKey: ['learning-test-copy-sources', 'author-1'],
    })
    expect(invalidateQueries).toHaveBeenNthCalledWith(3, {
      queryKey: ['learning-owned-test-library', 'author-1'],
    })
  })

  it('should_invalidate_actor_queries_when_the_mutation_outcome_is_uncertain', async () => {
    vi.mocked(topicAuthoringApi.removeExercise).mockRejectedValueOnce(
      new Error('Connection lost')
    )
    const queryClient = new QueryClient()
    const invalidateQueries = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined)
    const wrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client: queryClient }, children)
    const { result } = renderHook(
      () => useRemoveLearningTopicExercise('author-1', 'topic-1'),
      { wrapper }
    )

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          topicId: 'topic-1',
          testId: 'test-1',
          expectedRevision: 4,
          choice: 'DELETE',
          operationId: 'operation-2',
        })
      ).rejects.toThrow('Connection lost')
    })

    expect(invalidateQueries).toHaveBeenCalledTimes(3)
  })
})
