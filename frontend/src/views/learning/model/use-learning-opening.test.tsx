import { useCallback } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useLearningOpening } from './use-learning-opening'

function useTopicExerciseOpening() {
  const isActive = useCallback(() => true, [])
  return useLearningOpening('test-1', true, isActive, 'topic-1')
}

describe('useLearningOpening for a topic exercise', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_open_the_embedded_exercise_using_its_topic_bound_ticket', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicExerciseOpeningTicket: {
              ticket: 'exercise-ticket',
              admissionDeadline: 1_800_000_000_000,
            },
          },
        })
      )
      .mockResolvedValueOnce(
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

    const { result } = renderHook(useTopicExerciseOpening)

    await waitFor(() =>
      expect(result.current.opened?.openingId).toBe('opening-1')
    )
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining('"topicId":"topic-1"'),
      })
    )
    expect(fetch.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining(
          '"topicId":"topic-1","testId":"test-1","ticket":"exercise-ticket"'
        ),
      })
    )
  })

  it('should_reuse_the_exercise_ticket_after_a_transient_open_failure', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicExerciseOpeningTicket: {
              ticket: 'exercise-ticket',
              admissionDeadline: 1_800_000_000_000,
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          errors: [
            {
              message: 'Temporary failure',
              extensions: { code: 'INTERNAL_SERVER_ERROR' },
            },
          ],
        })
      )
      .mockResolvedValueOnce(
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

    const { result } = renderHook(useTopicExerciseOpening)
    await waitFor(() => expect(result.current.error).toBe('Temporary failure'))

    act(() => result.current.retry())

    await waitFor(() =>
      expect(result.current.opened?.openingId).toBe('opening-1')
    )
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining('"ticket":"exercise-ticket"'),
      })
    )
    expect(fetch.mock.calls[2]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining('"ticket":"exercise-ticket"'),
      })
    )
  })
})
