import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SERVICE_TOKEN_STATUS,
  type ServiceTokenOutcome,
  forgetServiceToken,
  getServiceToken,
} from './service-token-cache'

const LIFETIME_MS = 300_000

function issued(token: string): ServiceTokenOutcome {
  return {
    status: SERVICE_TOKEN_STATUS.ISSUED,
    token,
    expiresAt: Date.now() + LIFETIME_MS,
  }
}

describe('getServiceToken', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    forgetServiceToken('access-a')
    forgetServiceToken('access-b')
    vi.useRealTimers()
  })

  it('should share one request between parallel calls and keep the token', async () => {
    const issue = vi.fn(async () => issued('service-a'))

    await Promise.all([
      getServiceToken('access-a', issue),
      getServiceToken('access-a', issue),
    ])
    const later = await getServiceToken('access-a', issue)

    expect(issue).toHaveBeenCalledOnce()
    expect(later).toMatchObject({ token: 'service-a' })
  })

  it('should never give the token of one person to another', async () => {
    await getServiceToken('access-a', async () => issued('service-a'))

    await expect(
      getServiceToken('access-b', async () => issued('service-b'))
    ).resolves.toMatchObject({ token: 'service-b' })
  })

  it('should ask again shortly before the token expires', async () => {
    const issue = vi.fn(async () => issued('service-a'))
    await getServiceToken('access-a', issue)

    vi.advanceTimersByTime(LIFETIME_MS - 31_000)
    await getServiceToken('access-a', issue)
    expect(issue).toHaveBeenCalledOnce()

    vi.advanceTimersByTime(1_000)
    await getServiceToken('access-a', issue)
    expect(issue).toHaveBeenCalledTimes(2)
  })

  it.each([
    SERVICE_TOKEN_STATUS.UNAUTHENTICATED,
    SERVICE_TOKEN_STATUS.UNAVAILABLE,
  ])('should not keep the outcome %s', async (status) => {
    const issue = vi.fn(async (): Promise<ServiceTokenOutcome> => ({ status }))

    await getServiceToken('access-a', issue)
    await getServiceToken('access-a', issue)

    expect(issue).toHaveBeenCalledTimes(2)
  })

  it('should not bring a token back when sign-out happens during the request', async () => {
    let finish: (outcome: ServiceTokenOutcome) => void = () => undefined
    const pending = getServiceToken(
      'access-a',
      () => new Promise((resolve) => (finish = resolve))
    )
    forgetServiceToken('access-a')
    finish(issued('service-a'))
    await pending

    const issue = vi.fn(async (): Promise<ServiceTokenOutcome> => ({
      status: SERVICE_TOKEN_STATUS.UNAUTHENTICATED,
    }))
    await getServiceToken('access-a', issue)

    expect(issue).toHaveBeenCalledOnce()
  })
})
