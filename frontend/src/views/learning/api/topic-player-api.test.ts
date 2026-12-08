import { afterEach, describe, expect, it, vi } from 'vitest'
import { mixedGapsContent } from '../model/learning-gaps-test-fixtures'
import { learningTopicPlayerApi } from './topic-player-api'

const topicContent = {
  schemaVersion: 1,
  title: 'Future forms',
  description: 'Learn how to talk about the future.',
  englishLevel: 'B1',
  materials: {
    schemaVersion: 1,
    type: 'doc',
    content: [],
  },
  exercises: [
    {
      testId: 'test-1',
      position: 0,
      title: 'Exercise 1',
      description: 'Choose the correct future form.',
      englishLevel: 'B1',
      versionNumber: 1,
      status: 'AVAILABLE',
    },
  ],
} as const

describe('Learning topic player API', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_read_topic_media_with_ticket_in_header_and_validate_image_type', async () => {
    const imageBytes = new Uint8Array([1, 2, 3])
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(imageBytes, {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      })
    )
    vi.stubGlobal('fetch', fetch)

    const media = await learningTopicPlayerApi.readTopicMedia(
      'topic/1',
      'asset 1',
      'signed-topic-ticket'
    )
    expect(media.type).toBe('image/png')
    expect(media.size).toBe(imageBytes.byteLength)
    expect(fetch).toHaveBeenCalledWith(
      '/api/proxy/learning/topics/topic%2F1/media/asset%201',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          'x-learning-topic-ticket': 'signed-topic-ticket',
          Accept: 'image/jpeg, image/png, image/webp',
        }),
        cache: 'no-store',
        credentials: 'same-origin',
      })
    )
  })

  it.each([
    ['text/html', 'unsupported media type'],
    ['image/svg+xml', 'unsupported media type'],
  ])('should_reject_topic_media_with_%s', async (contentType) => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        new Response('not an allowed image', {
          status: 200,
          headers: { 'Content-Type': contentType },
        })
      )
    )

    await expect(
      learningTopicPlayerApi.readTopicMedia('topic-1', 'asset-1', 'ticket')
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  it('should_reject_topic_media_larger_than_five_megabytes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        new Response(new Uint8Array(5 * 1024 * 1024 + 1), {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        })
      )
    )

    await expect(
      learningTopicPlayerApi.readTopicMedia('topic-1', 'asset-1', 'ticket')
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  it('should_issue_a_topic_opening_ticket_for_the_requested_topic', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        data: {
          issueLearningTopicOpeningTicket: {
            ticket: 'topic-ticket',
            admissionDeadline: 1_800_000_000_000,
          },
        },
      })
    )
    vi.stubGlobal('fetch', fetch)

    await expect(
      learningTopicPlayerApi.issueTopicOpeningTicket('topic-1')
    ).resolves.toEqual({
      ticket: 'topic-ticket',
      admissionDeadline: 1_800_000_000_000,
    })
    expect(fetch).toHaveBeenCalledWith(
      '/api/learning/graphql',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"topicId":"topic-1"'),
      })
    )
  })

  it('should_validate_the_opened_topic_content_before_returning_it', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        data: {
          openLearningTopic: {
            topicId: 'topic-1',
            versionNumber: 3,
            content: topicContent,
          },
        },
      })
    )
    vi.stubGlobal('fetch', fetch)

    await expect(
      learningTopicPlayerApi.openTopic('topic-1', 'topic-ticket')
    ).resolves.toEqual({
      topicId: 'topic-1',
      versionNumber: 3,
      content: topicContent,
    })
  })

  it('should_issue_an_exercise_opening_ticket_bound_to_topic_and_test', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        data: {
          issueLearningTopicExerciseOpeningTicket: {
            ticket: 'exercise-ticket',
            admissionDeadline: 1_800_000_000_000,
          },
        },
      })
    )
    vi.stubGlobal('fetch', fetch)

    await expect(
      learningTopicPlayerApi.issueExerciseOpeningTicket('topic-1', 'test-1')
    ).resolves.toEqual({
      ticket: 'exercise-ticket',
      admissionDeadline: 1_800_000_000_000,
    })
    expect(fetch).toHaveBeenCalledWith(
      '/api/learning/graphql',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"topicId":"topic-1","testId":"test-1"'),
      })
    )
  })

  it('should_open_the_exercise_with_the_same_topic_bound_ticket', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        data: {
          openLearningTopicExercise: {
            openingId: 'opening-1',
            openingCapability: null,
            expiresAt: '2026-12-06T12:00:00.000Z',
            content: {
              schemaVersion: 1,
              title: 'Exercise 1',
              description: '',
              groups: [],
            },
          },
        },
      })
    )
    vi.stubGlobal('fetch', fetch)

    await expect(
      learningTopicPlayerApi.openExercise(
        'topic-1',
        'test-1',
        'exercise-ticket'
      )
    ).resolves.toMatchObject({ openingId: 'opening-1' })
    expect(fetch).toHaveBeenCalledWith(
      '/api/learning/graphql',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining(
          '"topicId":"topic-1","testId":"test-1","ticket":"exercise-ticket"'
        ),
      })
    )
  })

  it('should_accept_multiple_choice_questions_in_a_topic_exercise', async () => {
    const multipleChoiceContent = {
      schemaVersion: 1,
      title: 'Exercise 1',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: { schemaVersion: 1, type: 'doc', content: [] },
          material: { schemaVersion: 1, type: 'doc', content: [] },
          questions: [
            {
              questionId: 'question-1',
              kind: 'MULTIPLE_CHOICE',
              prompt: { schemaVersion: 1, type: 'doc', content: [] },
              options: [
                {
                  optionId: 'option-1',
                  label: { schemaVersion: 1, type: 'doc', content: [] },
                },
                {
                  optionId: 'option-2',
                  label: { schemaVersion: 1, type: 'doc', content: [] },
                },
              ],
            },
          ],
        },
      ],
    } as const
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json({
          data: {
            openLearningTopicExercise: {
              openingId: 'opening-1',
              openingCapability: null,
              expiresAt: '2026-12-06T12:00:00.000Z',
              content: multipleChoiceContent,
            },
          },
        })
      )
    )

    await expect(
      learningTopicPlayerApi.openExercise(
        'topic-1',
        'test-1',
        'exercise-ticket'
      )
    ).resolves.toMatchObject({ content: multipleChoiceContent })
  })

  it('should_accept_text_questions_in_a_topic_exercise', async () => {
    const textContent = {
      schemaVersion: 1,
      title: 'Exercise 1',
      description: '',
      groups: [
        {
          groupId: 'group-1',
          title: '',
          instruction: { schemaVersion: 1, type: 'doc', content: [] },
          material: { schemaVersion: 1, type: 'doc', content: [] },
          questions: [
            {
              questionId: 'question-1',
              kind: 'TEXT',
              prompt: { schemaVersion: 1, type: 'doc', content: [] },
            },
          ],
        },
      ],
    } as const
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json({
          data: {
            openLearningTopicExercise: {
              openingId: 'opening-1',
              openingCapability: null,
              expiresAt: '2026-12-06T12:00:00.000Z',
              content: textContent,
            },
          },
        })
      )
    )

    await expect(
      learningTopicPlayerApi.openExercise(
        'topic-1',
        'test-1',
        'exercise-ticket'
      )
    ).resolves.toMatchObject({ content: textContent })
  })

  it('should_accept_mixed_gap_questions_in_a_topic_exercise', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json({
          data: {
            openLearningTopicExercise: {
              openingId: 'opening-1',
              openingCapability: null,
              expiresAt: '2026-12-06T12:00:00.000Z',
              content: mixedGapsContent,
            },
          },
        })
      )
    )

    await expect(
      learningTopicPlayerApi.openExercise(
        'topic-1',
        'test-1',
        'exercise-ticket'
      )
    ).resolves.toMatchObject({ content: mixedGapsContent })
  })

  it('should_reject_topic_content_that_does_not_match_the_player_contract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json({
          data: {
            openLearningTopic: {
              topicId: 'topic-1',
              versionNumber: 3,
              content: { ...topicContent, exercises: [{ testId: 'test-1' }] },
            },
          },
        })
      )
    )

    await expect(
      learningTopicPlayerApi.openTopic('topic-1', 'topic-ticket')
    ).rejects.toMatchObject({ name: 'LearningApiError' })
  })

  it('should_reject_restricted_exercise_metadata_in_the_topic_projection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json({
          data: {
            openLearningTopic: {
              topicId: 'topic-1',
              versionNumber: 3,
              content: {
                ...topicContent,
                exercises: [
                  {
                    ...topicContent.exercises[0],
                    status: 'RESTRICTED',
                    title: 'Hidden exercise title',
                  },
                ],
              },
            },
          },
        })
      )
    )

    await expect(
      learningTopicPlayerApi.openTopic('topic-1', 'topic-ticket')
    ).rejects.toMatchObject({ name: 'LearningApiError' })
  })
})
