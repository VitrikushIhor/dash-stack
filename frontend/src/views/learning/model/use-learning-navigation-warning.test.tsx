import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RequestLearningConfirmation } from './use-learning-confirmation'
import { useLearningNavigationWarning } from './use-learning-navigation-warning'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

describe('useLearningNavigationWarning', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState(null, '', '/')
  })

  it('should_restore_the_editor_entry_and_prompt_before_browser_back_navigation', () => {
    window.history.replaceState(
      { next: 'state' },
      '',
      '/learning/topics/topic-1/edit'
    )
    const forward = vi
      .spyOn(window.history, 'forward')
      .mockImplementation(() => {})
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {})
    const requestConfirmation = vi.fn<RequestLearningConfirmation>()
    const { unmount } = renderHook(() =>
      useLearningNavigationWarning(
        true,
        'Unsaved topic changes.',
        requestConfirmation
      )
    )
    const guardState: unknown = window.history.state
    if (!isRecord(guardState))
      throw new Error('History guard state was not installed')

    act(() => {
      window.dispatchEvent(
        new PopStateEvent('popstate', { state: { next: 'previous' } })
      )
    })

    expect(forward).toHaveBeenCalledOnce()
    expect(requestConfirmation).not.toHaveBeenCalled()
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate', { state: guardState }))
    })
    expect(requestConfirmation).toHaveBeenCalledOnce()
    const pending = requestConfirmation.mock.calls[0]?.[0]
    if (!pending) throw new Error('Navigation confirmation was not requested')
    expect(pending).toMatchObject({
      action: 'leave',
      title: 'Leave this page?',
      description: 'Unsaved topic changes.',
    })

    act(() => pending.onConfirm())
    expect(go).toHaveBeenCalledWith(-2)
    const unload = new Event('beforeunload', { cancelable: true })
    act(() => window.dispatchEvent(unload))
    expect(unload.defaultPrevented).toBe(false)
    unmount()
  })

  it('should_not_intercept_navigation_or_unload_when_there_are_no_unsaved_changes', () => {
    const requestConfirmation = vi.fn<RequestLearningConfirmation>()
    const { unmount } = renderHook(() =>
      useLearningNavigationWarning(
        false,
        'No unsaved changes.',
        requestConfirmation
      )
    )
    const link = document.createElement('a')
    link.href = '/learning/tests/test-1/edit'
    document.body.append(link)
    const click = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    })
    const unload = new Event('beforeunload', { cancelable: true })

    act(() => {
      link.dispatchEvent(click)
      window.dispatchEvent(unload)
    })

    expect(click.defaultPrevented).toBe(false)
    expect(unload.defaultPrevented).toBe(false)
    expect(requestConfirmation).not.toHaveBeenCalled()
    link.remove()
    unmount()
  })
})
