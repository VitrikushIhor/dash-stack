import { cookies } from 'next/headers'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { COOKIE_CONFIG } from '@/shared/lib/session-cookies'
import { POST } from './route'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))

function mockCookies(values: Record<string, string>) {
  vi.mocked(cookies).mockResolvedValue({
    get: vi.fn((name: string) =>
      values[name] ? { value: values[name] } : undefined
    ),
  } as unknown as Awaited<ReturnType<typeof cookies>>)
}

function authRefreshResponse() {
  const response = Response.json({ authenticated: true })
  response.headers.append(
    'set-cookie',
    `${COOKIE_CONFIG.ACCESS_TOKEN.name}=new-access; Path=/; HttpOnly`
  )
  response.headers.append(
    'set-cookie',
    `${COOKIE_CONFIG.REFRESH_TOKEN.name}=new-refresh; Path=/; HttpOnly`
  )
  return response
}

describe('Learning GraphQL route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should_forward_to_graphql_without_appending_the_rest_api_prefix', async () => {
    mockCookies({ access_token: 'server-access' })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        data: { createLearningTest: { testId: 'test-1', revision: 0 } },
      })
    )
    const request = new NextRequest(
      'http://localhost:3000/api/learning/graphql',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'mutation { createLearningTest { testId revision } }',
          variables: {},
        }),
      }
    )

    const response = await POST(request)
    expect(response.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:8000/graphql',
      expect.objectContaining({
        method: 'POST',
        cache: 'no-store',
        headers: expect.objectContaining({
          Authorization: 'Bearer server-access',
        }),
      })
    )
  })

  it('should_refresh_only_for_the_standard_expired_access_guard_error', async () => {
    mockCookies({ access_token: 'old-access', refresh_token: 'refresh-secret' })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        errors: [
          {
            message: 'Learning opening has expired',
            extensions: { code: 'UNAUTHORIZED' },
          },
        ],
      })
    )
    const request = new NextRequest(
      'http://localhost:3000/api/learning/graphql',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query:
            'mutation { openLearningTest(testId: "x", ticket: "t") { openingId } }',
        }),
      }
    )

    const response = await POST(request)
    expect(response.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('should_retry_graphql_once_with_refreshed_server_cookies_for_an_auth_guard_error', async () => {
    mockCookies({ access_token: 'old-access', refresh_token: 'refresh-secret' })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          errors: [
            {
              message: 'Invalid access token',
              extensions: { code: 'UNAUTHORIZED' },
            },
          ],
        })
      )
      .mockResolvedValueOnce(authRefreshResponse())
      .mockResolvedValueOnce(
        Response.json({ data: { learningTestDraft: { testId: 'test-1' } } })
      )
    const request = new NextRequest(
      'http://localhost:3000/api/learning/graphql',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'query { learningTestDraft(testId: "test-1") { testId } }',
        }),
      }
    )

    const response = await POST(request)
    expect(response.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(3)
    expect(fetchSpy.mock.calls[2]?.[0]).toBe('http://localhost:8000/graphql')
    const retriedRequest = fetchSpy.mock.calls[2]?.[1]
    expect(retriedRequest?.headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer new-access' })
    )
    expect(
      response.headers
        .getSetCookie()
        .some((cookie) =>
          cookie.startsWith(`${COOKIE_CONFIG.ACCESS_TOKEN.name}=new-access`)
        )
    ).toBe(true)
  })

  it('should_refresh_before_sending_when_only_a_refresh_cookie_remains', async () => {
    mockCookies({ refresh_token: 'refresh-without-access' })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(authRefreshResponse())
      .mockResolvedValueOnce(
        Response.json({
          data: { openLearningTest: { openingId: 'opening-1' } },
        })
      )
    const response = await POST(
      new NextRequest('http://localhost:3000/api/learning/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query:
            'mutation { openLearningTest(testId: "x", ticket: "t") { openingId } }',
        }),
      })
    )
    expect(response.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(fetchSpy.mock.calls[0]?.[0]).toContain('/auth/refresh')
    expect(fetchSpy.mock.calls[1]?.[1]?.headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer new-access' })
    )
  })

  it('should_not_replay_an_operation_when_the_response_contains_partial_data', async () => {
    mockCookies({
      access_token: 'access',
      refresh_token: 'partial-response-refresh',
    })
    const payload = {
      data: { createLearningTest: { testId: 'created-1', revision: 0 } },
      errors: [
        {
          message: 'Invalid access token',
          extensions: { code: 'UNAUTHORIZED' },
        },
      ],
    }
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(payload))
    const response = await POST(
      new NextRequest('http://localhost:3000/api/learning/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'mutation { createLearningTest { testId revision } }',
        }),
      })
    )
    expect(await response.json()).toEqual(payload)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('should_forward_crawler_and_prefetch_headers_to_the_opening_counter', async () => {
    mockCookies({})
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ data: {} }))
    await POST(
      new NextRequest('http://localhost:3000/api/learning/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'user-agent': 'ExampleBot',
          'sec-purpose': 'prefetch',
        },
        body: '{}',
      })
    )
    expect(fetchSpy.mock.calls[0]?.[1]?.headers).toEqual(
      expect.objectContaining({
        'user-agent': 'ExampleBot',
        'sec-purpose': 'prefetch',
      })
    )
  })

  it('should_forward_the_trusted_ingress_ip_for_guest_throttling', async () => {
    mockCookies({})
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ data: {} }))
    await POST(
      new NextRequest('http://localhost:3000/api/learning/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-real-ip': '203.0.113.7',
        },
        body: '{}',
      })
    )

    expect(fetchSpy.mock.calls[0]?.[1]?.headers).toEqual(
      expect.objectContaining({ 'x-real-ip': '203.0.113.7' })
    )
  })

  it('should_stop_after_one_refresh_when_the_new_access_token_is_also_rejected', async () => {
    mockCookies({
      access_token: 'rejected-access',
      refresh_token: 'rejected-refresh',
    })
    const rejection = {
      errors: [
        {
          message: 'Invalid access token',
          extensions: { code: 'UNAUTHORIZED' },
        },
      ],
      data: null,
    }
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(rejection))
      .mockResolvedValueOnce(authRefreshResponse())
      .mockResolvedValueOnce(Response.json(rejection))
    const response = await POST(
      new NextRequest('http://localhost:3000/api/learning/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
    )

    expect(response.status).toBe(401)
    expect(await response.json()).toMatchObject({ code: 'UNAUTHORIZED' })
    expect(fetchSpy).toHaveBeenCalledTimes(3)
  })
})
