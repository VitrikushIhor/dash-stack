import { afterEach, describe, expect, it, vi } from 'vitest'
import { pause, reconnectDelay } from './reconnect-delay'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('reconnectDelay', () => {
  it.each([
    [0, 500, 1_000],
    [1, 1_000, 2_000],
    [3, 4_000, 8_000],
    [5, 15_000, 30_000],
    [50, 15_000, 30_000],
  ])(
    'should wait after %i failures between %i and %i ms',
    (failures, shortest, longest) => {
      vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(1)

      expect(reconnectDelay(failures)).toBe(shortest)
      expect(reconnectDelay(failures)).toBe(longest)
    }
  )
})

describe('pause', () => {
  it('should end at once when the signal is aborted', async () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    const waiting = pause(30_000, controller.signal)

    controller.abort()

    await expect(waiting).resolves.toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
  })
})
