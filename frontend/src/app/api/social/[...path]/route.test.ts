import { cookies } from 'next/headers'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/shared/config/env'
import { forgetServiceToken } from '@/shared/lib/service-token-cache'
import { COOKIE_CONFIG } from '@/shared/lib/session-cookies'
import { DELETE, GET, POST, PUT } from './route'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))

const TOKEN_URL = 'http://localhost:8000/api/auth/service-token'
const REFRESH_URL = 'http://localhost:8000/api/auth/refresh'
const PROFILE_URL = 'http://localhost:8100/v1/me/profile'
const ACCESS_TOKENS = ['access-a', 'access-b', 'new-access']

type Upstream = (init: RequestInit) => Response | Promise<Response>

function signInAs(values: Record<string, string>) {
  vi.mocked(cookies).mockResolvedValue({
    get: (name: string) => (values[name] ? { value: values[name] } : undefined),
  } as unknown as Awaited<ReturnType<typeof cookies>>)
}

function mockUpstreams(upstreams: Record<string, Upstream>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const upstream = upstreams[String(url)]
    if (!upstream) throw new Error(`Unexpected request to ${String(url)}`)
    return upstream(init ?? {})
  })
}

function authorizationOf(init: RequestInit): string | null {
  return new Headers(init.headers).get('authorization')
}

function issueTokenFor(init: RequestInit): Response {
  const accessToken = authorizationOf(init)?.replace('Bearer ', '')
  return Response.json({
    token: `service-of-${accessToken}`,
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
  })
}

function refreshedSession(): Response {
  const response = Response.json({ authenticated: true })
  for (const cookie of [
    `${COOKIE_CONFIG.ACCESS_TOKEN.name}=new-access; Path=/; HttpOnly`,
    `${COOKIE_CONFIG.REFRESH_TOKEN.name}=session; Path=/; HttpOnly`,
  ]) {
    response.headers.append('set-cookie', cookie)
  }
  return response
}

function call(
  handler: typeof GET,
  path: string[],
  init: ConstructorParameters<typeof NextRequest>[1] = {}
) {
  return handler(
    new NextRequest(`http://localhost:3000/api/social/${path.join('/')}`, init),
    { params: Promise.resolve({ path }) }
  )
}

const PROFILE = ['v1', 'me', 'profile']

describe('Social proxy route (/api/social/[...path])', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true
    ACCESS_TOKENS.forEach(forgetServiceToken)
    signInAs({ access_token: 'access-a', refresh_token: 'session' })
  })

  afterEach(() => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('should answer 404 without any request while chat is off', async () => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
    const fetchSpy = mockUpstreams({})

    const response = await call(GET, PROFILE)

    expect(response.status).toBe(404)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  describe('forwarding', () => {
    it('should send the service token and only the needed headers', async () => {
      const social = vi.fn<Upstream>(() => Response.json({ name: 'Olena' }))
      mockUpstreams({ [TOKEN_URL]: issueTokenFor, [PROFILE_URL]: social })

      const response = await call(GET, PROFILE, {
        headers: {
          cookie: 'access_token=access-a',
          connection: 'keep-alive',
          'x-forwarded-host': 'evil.example',
          authorization: 'Bearer from-browser',
        },
      })

      const headers = new Headers(social.mock.calls[0]?.[0].headers)
      expect([...headers.keys()].sort()).toEqual([
        'accept',
        'authorization',
        'x-request-id',
      ])
      expect(headers.get('authorization')).toBe('Bearer service-of-access-a')
      await expect(response.json()).resolves.toEqual({ name: 'Olena' })
    })

    it('should forward the idempotency key', async () => {
      const social = vi.fn<Upstream>(() => Response.json({}))
      mockUpstreams({ [TOKEN_URL]: issueTokenFor, [PROFILE_URL]: social })

      await call(POST, PROFILE, {
        method: 'POST',
        headers: { 'idempotency-key': 'key-1' },
      })

      const headers = new Headers(social.mock.calls[0]?.[0].headers)
      expect(headers.get('idempotency-key')).toBe('key-1')
    })

    it('should return Retry-After but no cookie of social-chat', async () => {
      mockUpstreams({
        [TOKEN_URL]: issueTokenFor,
        [PROFILE_URL]: () =>
          Response.json(
            { code: 'RATE_LIMITED' },
            {
              status: 429,
              headers: { 'retry-after': '20', 'set-cookie': 'tracking=1' },
            }
          ),
      })

      const response = await call(GET, PROFILE)

      expect(response.status).toBe(429)
      expect(response.headers.get('retry-after')).toBe('20')
      expect(response.headers.getSetCookie()).toEqual([])
    })

    it('should not expose the service token to the browser', async () => {
      mockUpstreams({
        [TOKEN_URL]: issueTokenFor,
        [PROFILE_URL]: () => Response.json({}),
      })

      const response = await call(GET, PROFILE)
      const visible = [
        await response.text(),
        JSON.stringify([...response.headers]),
      ].join()

      expect(visible).not.toContain('service-of-access-a')
    })

    it('should forward the method, body, query and error of social-chat', async () => {
      const social = vi.fn<Upstream>(() =>
        Response.json({ code: 'VALIDATION_FAILED' }, { status: 400 })
      )
      mockUpstreams({
        [TOKEN_URL]: issueTokenFor,
        [`${PROFILE_URL}?draft=1`]: social,
      })

      const response = await PUT(
        new NextRequest(
          'http://localhost:3000/api/social/v1/me/profile?draft=1',
          {
            method: 'PUT',
            body: '{"displayName":""}',
            headers: { 'content-type': 'application/json' },
          }
        ),
        { params: Promise.resolve({ path: PROFILE }) }
      )

      const sent = social.mock.calls[0]?.[0]
      expect(sent?.method).toBe('PUT')
      expect(new TextDecoder().decode(sent?.body as ArrayBuffer)).toBe(
        '{"displayName":""}'
      )
      expect(response.status).toBe(400)
      await expect(response.json()).resolves.toEqual({
        code: 'VALIDATION_FAILED',
      })
    })

    it('should reuse the token of one person and never share it', async () => {
      const seen: (string | null)[] = []
      const issue = vi.fn<Upstream>(issueTokenFor)
      mockUpstreams({
        [TOKEN_URL]: issue,
        [PROFILE_URL]: (init) => {
          seen.push(authorizationOf(init))
          return Response.json({})
        },
      })

      await call(GET, PROFILE)
      await call(GET, PROFILE)
      signInAs({ access_token: 'access-b', refresh_token: 'other-session' })
      await call(GET, PROFILE)

      expect(issue).toHaveBeenCalledTimes(2)
      expect(seen).toEqual([
        'Bearer service-of-access-a',
        'Bearer service-of-access-a',
        'Bearer service-of-access-b',
      ])
    })
  })

  describe('rejected requests', () => {
    it.each([
      [['hubs', 'chat']],
      [['health', 'ready']],
      [['openapi', 'v1.json']],
      [['v1']],
      [['V1', 'me']],
      [['v1', '..', 'hubs', 'chat']],
      [['v1', '%2e%2e', 'health', 'ready']],
      [['v1', '%252e%252e%252fhealth']],
      [['v1%2f..%2fhealth', 'ready']],
      [['', 'evil.example', 'v1']],
    ])('should reject the path %j', async (path) => {
      const fetchSpy = mockUpstreams({})

      const response = await call(GET, path)

      expect(response.status).toBe(400)
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it.each([
      ['POST', POST],
      ['PUT', PUT],
      ['DELETE', DELETE],
    ])('should reject %s from a foreign Origin', async (method, handler) => {
      const fetchSpy = mockUpstreams({})

      const response = await call(handler, PROFILE, {
        method,
        headers: { origin: 'https://evil.example', cookie: 'access_token=a' },
      })

      expect(response.status).toBe(403)
      expect(fetchSpy).not.toHaveBeenCalled()
    })
  })

  describe('session', () => {
    it('should refresh the session and repeat the request once', async () => {
      const social = vi.fn<Upstream>(() => Response.json({}))
      mockUpstreams({
        [TOKEN_URL]: (init) =>
          authorizationOf(init) === 'Bearer access-a'
            ? new Response(null, { status: 401 })
            : issueTokenFor(init),
        [REFRESH_URL]: refreshedSession,
        [PROFILE_URL]: social,
      })

      const response = await call(GET, PROFILE)

      expect(response.status).toBe(200)
      expect(social).toHaveBeenCalledOnce()
      expect(response.cookies.get('access_token')?.value).toBe('new-access')
    })

    it('should refresh before the first request when the access cookie is gone', async () => {
      signInAs({ refresh_token: 'session' })
      const issue = vi.fn<Upstream>(issueTokenFor)
      mockUpstreams({
        [TOKEN_URL]: issue,
        [REFRESH_URL]: refreshedSession,
        [PROFILE_URL]: () => Response.json({}),
      })

      const response = await call(GET, PROFILE)

      expect(response.status).toBe(200)
      expect(issue).toHaveBeenCalledOnce()
    })

    it('should answer 401 and clear the cookies when core-api ended the session', async () => {
      mockUpstreams({
        [TOKEN_URL]: () => new Response(null, { status: 401 }),
        [REFRESH_URL]: () => new Response(null, { status: 401 }),
      })

      const response = await call(GET, PROFILE)

      expect(response.status).toBe(401)
      expect(response.cookies.get('access_token')?.value).toBe('')
      expect(response.cookies.get('refresh_token')?.value).toBe('')
    })

    it('should answer 401 without any request for a signed-out person', async () => {
      signInAs({})
      const fetchSpy = mockUpstreams({})

      const response = await call(GET, PROFILE)

      expect(response.status).toBe(401)
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('should not treat a 401 from social-chat as a sign-out', async () => {
      mockUpstreams({
        [TOKEN_URL]: issueTokenFor,
        [PROFILE_URL]: () => new Response(null, { status: 401 }),
      })

      const first = await call(GET, PROFILE)
      expect(first.status).toBe(502)
      expect(first.headers.getSetCookie()).toEqual([])
    })

    it('should not use up the token limit while social-chat rejects every token', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      const issue = vi.fn<Upstream>(issueTokenFor)
      mockUpstreams({
        [TOKEN_URL]: issue,
        [PROFILE_URL]: () => new Response(null, { status: 401 }),
      })

      await call(GET, PROFILE)
      vi.setSystemTime(Date.now() + 29_000)
      await call(GET, PROFILE)
      expect(issue).toHaveBeenCalledOnce()

      vi.setSystemTime(Date.now() + 1_000)
      await call(GET, PROFILE)
      await call(GET, PROFILE)
      expect(issue).toHaveBeenCalledTimes(2)
    })
  })

  describe('unavailable services', () => {
    it.each<[string, Upstream]>([
      ['has no keys', () => new Response(null, { status: 503 })],
      ['limits the person', () => new Response(null, { status: 429 })],
      ['sends another shape', () => Response.json({ accessToken: 'x' })],
      ['does not answer', () => Promise.reject(new Error('ECONNREFUSED'))],
    ])('should answer 502 when core-api %s', async (_reason, issue) => {
      mockUpstreams({ [TOKEN_URL]: issue })

      const response = await call(GET, PROFILE)

      expect(response.status).toBe(502)
      expect(response.headers.getSetCookie()).toEqual([])
    })

    it.each<[string, Upstream]>([
      ['does not answer', () => Promise.reject(new Error('ECONNREFUSED'))],
      [
        'redirects',
        () =>
          new Response(null, {
            status: 302,
            headers: { location: 'https://evil.example' },
          }),
      ],
    ])('should answer 502 when social-chat %s', async (_reason, social) => {
      mockUpstreams({ [TOKEN_URL]: issueTokenFor, [PROFILE_URL]: social })

      const response = await call(GET, PROFILE)

      expect(response.status).toBe(502)
    })
  })
})
