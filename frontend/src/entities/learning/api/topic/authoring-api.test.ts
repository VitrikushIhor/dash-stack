import { afterEach, describe, expect, it, vi } from 'vitest'
import { type LearningTopicDraft } from '../../model/learning-topic-content.schema'
import { type LearningTestCopySourcesQueryVariables } from '../graphql'
import { topicAuthoringApi } from './authoring-api'

const topicDraft: LearningTopicDraft = {
  topicId: 'topic-1',
  revision: 3,
  accessRevision: 2,
  visibility: 'PRIVATE' as const,
  content: {
    schemaVersion: 1,
    title: 'Future forms',
    description: 'Predictions and plans.',
    englishLevel: 'B1',
    materials: {
      schemaVersion: 1,
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'We use will.', marks: [{ type: 'bold' }] },
          ],
        },
      ],
    },
  },
  exercises: [],
}

describe('topicAuthoringApi.getDraft', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns a validated structured topic draft', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: { learningTopicDraft: topicDraft } }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        )
      )
    )

    await expect(topicAuthoringApi.getDraft('topic-1')).resolves.toEqual(
      topicDraft
    )
  })

  it('rejects malformed materials returned by the server', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              learningTopicDraft: {
                ...topicDraft,
                content: {
                  ...topicDraft.content,
                  materials: {
                    schemaVersion: 1,
                    type: 'doc',
                    content: [{ type: 'rawHtml' }],
                  },
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    )

    await expect(topicAuthoringApi.getDraft('topic-1')).rejects.toThrow(
      'Learning service returned a draft with an unsupported format.'
    )
  })
})

describe('topicAuthoringApi.create', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the stable operation ID with the topic creation mutation', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { createLearningTopic: { topicId: 'topic-1', revision: 0 } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      topicAuthoringApi.create('4f7d4fd3-25f1-45f3-8c85-05b99061e2d7')
    ).resolves.toEqual({ topicId: 'topic-1', revision: 0 })
    const request = fetchMock.mock.calls[0]?.[1]
    expect(JSON.parse(String(request?.body))).toMatchObject({
      variables: { operationId: '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7' },
    })
  })
})

describe('topicAuthoringApi.saveDraft', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the selected exercise order with the topic draft', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { saveLearningTopicDraft: { topicId: 'topic-1', revision: 5 } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    vi.stubGlobal('fetch', fetchMock)
    const exerciseOrder = ['exercise-2', 'exercise-1']

    await expect(
      topicAuthoringApi.saveDraft(
        'topic-1',
        4,
        topicDraft.content,
        exerciseOrder
      )
    ).resolves.toEqual({ topicId: 'topic-1', revision: 5 })
    expect(
      JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))
    ).toMatchObject({
      variables: { topicId: 'topic-1', expectedRevision: 4, exerciseOrder },
    })
  })
})

describe('topicAuthoringApi.restoreExercise', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the expected revision and operation ID to restore an exercise', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            restoreLearningTopicExercise: {
              topicId: 'topic-1',
              testId: 'exercise-2',
              revision: 5,
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    vi.stubGlobal('fetch', fetchMock)
    const operationId = '4f7d4fd3-25f1-45f3-8c85-05b99061e2d7'

    await expect(
      topicAuthoringApi.restoreExercise('topic-1', 'exercise-2', 4, operationId)
    ).resolves.toEqual({
      topicId: 'topic-1',
      testId: 'exercise-2',
      revision: 5,
    })
    expect(
      JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))
    ).toMatchObject({
      variables: {
        topicId: 'topic-1',
        testId: 'exercise-2',
        expectedRevision: 4,
        operationId,
      },
    })
  })
})

describe('topicAuthoringApi.searchCopySources', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends bounded search filters and validates copy source snapshots', async () => {
    const variables: LearningTestCopySourcesQueryVariables = {
      search: 'future forms',
      englishLevel: 'B1',
      sort: 'TITLE',
      page: 2,
      pageSize: 20,
    }
    const page = {
      items: [
        {
          testId: 'test-1',
          snapshot: 'PUBLISHED',
          revision: 3,
          title: 'Future forms',
          description: 'Predictions and plans.',
          englishLevel: 'B1',
          isOwnedByActor: false,
        },
      ],
      totalCount: 21,
      page: 2,
      pageSize: 20,
    }
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { learningTestCopySources: page },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      topicAuthoringApi.searchCopySources(variables)
    ).resolves.toEqual(page)
    expect(
      JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))
    ).toMatchObject({
      variables,
    })
  })
})
