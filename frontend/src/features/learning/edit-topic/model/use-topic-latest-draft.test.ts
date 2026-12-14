import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LearningApiError } from '@/entities/learning'
import type { TopicDraftView } from './learning-topic-editor-operations'
import { MISSING_LATEST, useTopicLatestDraft } from './use-topic-latest-draft'

const latestDraft = { revision: 4 } as TopicDraftView

function setup(options: {
  isActive?: boolean
  loadLatest: () => Promise<TopicDraftView | undefined>
}) {
  const reportFailure = vi.fn<(error: unknown) => void>()
  const onLoaded = vi.fn<(latest: TopicDraftView) => void>()
  const view = renderHook(() =>
    useTopicLatestDraft({
      isActive: () => options.isActive ?? true,
      loadLatest: options.loadLatest,
      reportFailure,
    })
  )
  return { ...view, reportFailure, onLoaded }
}

describe('useTopicLatestDraft', () => {
  it('should_pass_the_loaded_draft_to_the_callback_and_stop_reloading', async () => {
    const { result, onLoaded, reportFailure } = setup({
      loadLatest: () => Promise.resolve(latestDraft),
    })

    await act(() => result.current.reload(onLoaded, MISSING_LATEST.FAIL))

    expect(onLoaded).toHaveBeenCalledWith(latestDraft)
    expect(reportFailure).not.toHaveBeenCalled()
    expect(result.current.isReloadingLatest).toBe(false)
  })

  it('should_report_not_found_when_the_draft_is_missing_and_required', async () => {
    const { result, onLoaded, reportFailure } = setup({
      loadLatest: () => Promise.resolve(undefined),
    })

    await act(() => result.current.reload(onLoaded, MISSING_LATEST.FAIL))

    expect(onLoaded).not.toHaveBeenCalled()
    expect(reportFailure).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'NOT_FOUND' })
    )
  })

  it('should_stay_silent_when_the_draft_is_missing_and_ignored', async () => {
    const { result, onLoaded, reportFailure } = setup({
      loadLatest: () => Promise.resolve(undefined),
    })

    await act(() => result.current.reload(onLoaded, MISSING_LATEST.IGNORE))

    expect(onLoaded).not.toHaveBeenCalled()
    expect(reportFailure).not.toHaveBeenCalled()
  })

  it('should_report_the_error_when_loading_fails', async () => {
    const failure = new LearningApiError('Offline', 'NETWORK')
    const { result, onLoaded, reportFailure } = setup({
      loadLatest: () => Promise.reject(failure),
    })

    await act(() => result.current.reload(onLoaded, MISSING_LATEST.FAIL))

    expect(reportFailure).toHaveBeenCalledWith(failure)
    expect(result.current.isReloadingLatest).toBe(false)
  })

  it('should_ignore_the_result_after_the_page_became_inactive', async () => {
    const { result, onLoaded, reportFailure } = setup({
      isActive: false,
      loadLatest: () => Promise.resolve(latestDraft),
    })

    await act(() => result.current.reload(onLoaded, MISSING_LATEST.FAIL))

    expect(onLoaded).not.toHaveBeenCalled()
    expect(reportFailure).not.toHaveBeenCalled()
  })
})
