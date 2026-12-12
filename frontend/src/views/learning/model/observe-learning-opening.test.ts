import { describe, expect, it, vi } from 'vitest'
import { observeLearningOpening } from './observe-learning-opening'

describe('observeLearningOpening', () => {
  it('should_ignore_a_result_after_the_observer_is_unmounted', async () => {
    const mounted = false
    const onSuccess = vi.fn<(result: string) => void>()
    const onFailure = vi.fn<(failure: unknown) => void>()

    observeLearningOpening(Promise.resolve('opened'), {
      isMounted: () => mounted,
      isActive: () => true,
      onSuccess,
      onFailure,
    })
    await Promise.resolve()

    expect(onSuccess).not.toHaveBeenCalled()
    expect(onFailure).not.toHaveBeenCalled()
  })
})
