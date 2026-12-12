import { afterEach, describe, expect, it, vi } from 'vitest'
import { learningOwnedTopicLibraryApi } from './owned-topic-library-api'

describe('learningOwnedTopicLibraryApi', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_reject_a_topic_response_with_null_visibility', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              learningOwnedTopicLibrary: {
                items: [
                  {
                    topicId: 'topic-1',
                    title: 'Grammar',
                    description: '',
                    englishLevel: null,
                    visibility: null,
                    publishedAt: null,
                    updatedAt: '2026-12-03T12:00:00.000Z',
                    pageOpenCount: 0,
                  },
                ],
                totalCount: 1,
                page: 1,
                pageSize: 20,
              },
            },
          }),
          { headers: { 'Content-Type': 'application/json' } }
        )
      )
    )

    await expect(
      learningOwnedTopicLibraryApi.search({ page: 1 })
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    })
  })
})
