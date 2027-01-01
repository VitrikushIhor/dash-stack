import { cookies } from 'next/headers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/shared/config/env'
import { forgetServiceToken } from '@/shared/lib/service-token-cache'
import { socialServerApi } from './social-api.server'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))

const TOKEN_URL = 'http://localhost:8000/api/auth/service-token'
const PROFILE_URL = 'http://localhost:8100/v1/me/profile'
const ACCESS_TOKEN = 'access-a'

function signInWith(accessToken: string | undefined) {
  vi.mocked(cookies).mockResolvedValue({
    get: () => (accessToken ? { value: accessToken } : undefined),
  } as unknown as Awaited<ReturnType<typeof cookies>>)
}

function mockServices(answers: Record<string, () => Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const answer = answers[String(url)]
    if (!answer) throw new Error(`Unexpected request to ${String(url)}`)

    return answer()
  })
}

const issueToken = () =>
  Response.json({
    token: 'service-token',
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
  })

describe('socialServerApi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true
    forgetServiceToken(ACCESS_TOKEN)
    signInWith(ACCESS_TOKEN)
  })

  afterEach(() => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
    vi.restoreAllMocks()
  })

  it('should fail and call nothing while chat is off', async () => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
    const fetchSpy = mockServices({})

    await expect(socialServerApi.get('/v1/me/profile')).rejects.toMatchObject({
      statusCode: 502,
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('should call social-chat with the service token of the person', async () => {
    const fetchSpy = mockServices({
      [TOKEN_URL]: issueToken,
      [PROFILE_URL]: () => Response.json({ displayName: 'Olena' }),
    })

    await expect(socialServerApi.get('/v1/me/profile')).resolves.toEqual({
      displayName: 'Olena',
    })
    const headers = new Headers(fetchSpy.mock.calls[1]?.[1]?.headers)
    expect(headers.get('authorization')).toBe('Bearer service-token')
  })

  it('should stop the request when the caller aborts it', async () => {
    const fetchSpy = mockServices({
      [TOKEN_URL]: issueToken,
      [PROFILE_URL]: () => Response.json({}),
    })
    const controller = new AbortController()

    await socialServerApi.get('/v1/me/profile', { signal: controller.signal })
    const sent = fetchSpy.mock.calls[1]?.[1]?.signal
    expect(sent?.aborted).toBe(false)
    controller.abort()

    expect(sent?.aborted).toBe(true)
  })

  it('should fail with 401 and call nothing without a session', async () => {
    signInWith(undefined)
    const fetchSpy = mockServices({})

    await expect(socialServerApi.get('/v1/me/profile')).rejects.toMatchObject({
      statusCode: 401,
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('should not sign the person out when social-chat rejects the token', async () => {
    mockServices({
      [TOKEN_URL]: issueToken,
      [PROFILE_URL]: () => new Response(null, { status: 401 }),
    })

    await expect(socialServerApi.get('/v1/me/profile')).rejects.toMatchObject({
      statusCode: 502,
      code: 'UPSTREAM_UNAVAILABLE',
    })
  })
})
