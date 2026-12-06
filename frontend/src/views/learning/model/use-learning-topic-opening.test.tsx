import { useCallback } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useLearningTopicOpening } from './use-learning-topic-opening'

function useTopicOpening() {
  const isActive = useCallback(() => true, [])
  return useLearningTopicOpening('topic-1', true, isActive)
}

describe('useLearningTopicOpening', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('should_open_the_topic_after_issuing_its_ticket', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicOpeningTicket: {
              ticket: 'topic-ticket',
              admissionDeadline: 1_800_000_000_000,
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            openLearningTopic: {
              topicId: 'topic-1',
              versionNumber: 2,
              content: {
                schemaVersion: 1,
                title: 'Future forms',
                description: '',
                englishLevel: null,
                materials: {
                  schemaVersion: 1,
                  type: 'doc',
                  content: [],
                },
                exercises: [],
              },
            },
          },
        })
      )
    vi.stubGlobal('fetch', fetch)

    const { result } = renderHook(useTopicOpening)

    await waitFor(() => expect(result.current.opened?.topicId).toBe('topic-1'))
    expect(result.current.error).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining('"ticket":"topic-ticket"'),
      })
    )
  })

  it('should_retry_a_transient_open_with_the_same_ticket', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicOpeningTicket: {
              ticket: 'topic-ticket',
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
            openLearningTopic: {
              topicId: 'topic-1',
              versionNumber: 2,
              content: {
                schemaVersion: 1,
                title: 'Future forms',
                description: '',
                englishLevel: null,
                materials: {
                  schemaVersion: 1,
                  type: 'doc',
                  content: [],
                },
                exercises: [],
              },
            },
          },
        })
      )
    vi.stubGlobal('fetch', fetch)

    const { result } = renderHook(useTopicOpening)
    await waitFor(() => expect(result.current.error).toBe('Temporary failure'))

    act(() => result.current.retry())

    await waitFor(() => expect(result.current.opened?.topicId).toBe('topic-1'))
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining('"ticket":"topic-ticket"'),
      })
    )
    expect(fetch.mock.calls[2]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining('"ticket":"topic-ticket"'),
      })
    )
  })

  it('should_issue_a_new_ticket_after_the_opening_receipt_expires', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicOpeningTicket: {
              ticket: 'expired-ticket',
              admissionDeadline: 1_800_000_000_000,
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          errors: [
            {
              message: 'Learning operation receipt has expired',
              extensions: { code: 'LEARNING_RECEIPT_EXPIRED' },
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            issueLearningTopicOpeningTicket: {
              ticket: 'new-ticket',
              admissionDeadline: 1_800_000_000_000,
            },
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          data: {
            openLearningTopic: {
              topicId: 'topic-1',
              versionNumber: 2,
              content: {
                schemaVersion: 1,
                title: 'Future forms',
                description: '',
                englishLevel: null,
                materials: {
                  schemaVersion: 1,
                  type: 'doc',
                  content: [],
                },
                exercises: [],
              },
            },
          },
        })
      )
    vi.stubGlobal('fetch', fetch)

    const { result } = renderHook(useTopicOpening)
    await waitFor(() => expect(result.current.error).toBeTruthy())
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.opened?.topicId).toBe('topic-1'))

    expect(fetch).toHaveBeenCalledTimes(4)
    expect(fetch.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining('"ticket":"expired-ticket"'),
      })
    )
    expect(fetch.mock.calls[3]?.[1]).toEqual(
      expect.objectContaining({
        body: expect.stringContaining('"ticket":"new-ticket"'),
      })
    )
  })
})
