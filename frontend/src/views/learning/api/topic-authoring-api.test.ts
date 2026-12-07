import { afterEach, describe, expect, it, vi } from 'vitest'
import { topicAuthoringApi } from './topic-authoring-api'

describe('topic authoring API', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_remove_an_exercise_with_revision_and_idempotency_fields', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        data: {
          removeLearningTopicExercise: {
            topicId: 'topic-1',
            testId: 'test-1',
            revision: 8,
            result: 'KEPT_PRIVATE',
          },
        },
      })
    )
    vi.stubGlobal('fetch', fetch)

    const result = await topicAuthoringApi.removeExercise({
      topicId: 'topic-1',
      testId: 'test-1',
      expectedRevision: 7,
      choice: 'KEEP_PRIVATE',
      operationId: 'operation-1',
    })

    expect(result).toEqual({
      topicId: 'topic-1',
      testId: 'test-1',
      revision: 8,
      result: 'KEPT_PRIVATE',
    })
    expect(fetch).toHaveBeenCalledWith(
      '/api/learning/graphql',
      expect.objectContaining({
        body: expect.stringContaining('operation-1'),
      })
    )
  })

  it('should_reject_an_unknown_removal_result_from_the_graphql_boundary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json({
          data: {
            removeLearningTopicExercise: {
              topicId: 'topic-1',
              testId: 'test-1',
              revision: 8,
              result: 'RESTORED',
            },
          },
        })
      )
    )

    await expect(
      topicAuthoringApi.removeExercise({
        topicId: 'topic-1',
        testId: 'test-1',
        expectedRevision: 7,
        choice: 'DELETE',
        operationId: 'operation-2',
      })
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
})
