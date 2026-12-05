import { type ReactNode, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { learningApi } from '../api/learning-api'
import {
  type LearningVisibility,
  useLearningPublication,
} from './use-learning-publication'

function Wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  )
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useLearningPublication', () => {
  afterEach(() => vi.restoreAllMocks())

  it('should_reuse_the_original_ticket_and_revision_after_an_uncertain_publication', async () => {
    const issue = vi
      .spyOn(learningApi, 'issuePublicationTicket')
      .mockResolvedValue({ ticket: 'publish-ticket' })
    const publish = vi
      .spyOn(learningApi, 'publishTest')
      .mockRejectedValueOnce(new Error('Connection lost'))
      .mockResolvedValueOnce({ testId: 'test-1', versionNumber: 1 })
    const onPublished = vi.fn()
    const onFailure = vi.fn()
    const { result } = renderHook(
      () =>
        useLearningPublication({
          testId: 'test-1',
          onPublished,
          onFailure,
          isActive: () => true,
          onVisibilityChanged: async () => undefined,
        }),
      { wrapper: Wrapper }
    )

    act(() => result.current.publish(4))
    await waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1))
    expect(result.current.hasPendingPublication).toBe(true)
    act(() => result.current.publish(5))
    await waitFor(() => expect(onPublished).toHaveBeenCalledTimes(1))

    expect(issue).toHaveBeenCalledTimes(1)
    expect(publish.mock.calls).toEqual([
      ['test-1', 4, 'publish-ticket'],
      ['test-1', 4, 'publish-ticket'],
    ])
    expect(result.current.hasPendingPublication).toBe(false)
  })

  it('should_preserve_the_original_visibility_operation_when_retried', async () => {
    const issue = vi
      .spyOn(learningApi, 'issueVisibilityTicket')
      .mockResolvedValue({ ticket: 'access-ticket' })
    const change = vi
      .spyOn(learningApi, 'changeVisibility')
      .mockRejectedValueOnce(new Error('Response lost'))
      .mockResolvedValueOnce({
        testId: 'test-1',
        visibility: 'PUBLIC',
        accessRevision: 3,
      })
    const onFailure = vi.fn()
    const onVisibilityChanged = vi
      .fn<(revision: number, visibility: LearningVisibility) => Promise<void>>()
      .mockResolvedValue(undefined)
    const { result } = renderHook(
      () =>
        useLearningPublication({
          testId: 'test-1',
          onPublished: vi.fn(),
          onFailure,
          isActive: () => true,
          onVisibilityChanged,
        }),
      { wrapper: Wrapper }
    )

    act(() =>
      result.current.changeVisibility({ revision: 2, target: 'PUBLIC' })
    )
    await waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1))
    act(() =>
      result.current.changeVisibility({ revision: 9, target: 'PRIVATE' })
    )
    await waitFor(() =>
      expect(onVisibilityChanged).toHaveBeenCalledWith(3, 'PUBLIC')
    )

    expect(issue).toHaveBeenCalledTimes(1)
    expect(change.mock.calls).toEqual([
      ['test-1', 2, 'PUBLIC', 'access-ticket'],
      ['test-1', 2, 'PUBLIC', 'access-ticket'],
    ])
  })
})
