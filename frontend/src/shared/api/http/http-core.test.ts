import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './api-error'
import { createHttpClient } from './http-core'

describe('createHttpClient unauthorized handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('does not invoke the global unauthorized handler for an optional identity request', async () => {
    const onUnauthorized = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            statusCode: 401,
            message: 'Unauthorized',
            error: 'Unauthorized',
          }),
          { status: 401, headers: { 'content-type': 'application/json' } }
        )
      )
    )
    const client = createHttpClient({
      baseURL: 'http://example.test',
      getHeaders: () => ({}),
      onUnauthorized,
    })

    await expect(
      client.get('/me', { suppressUnauthorizedHandler: true })
    ).rejects.toMatchObject({ statusCode: 401 })
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('preserves the global unauthorized handler for protected requests', async () => {
    const onUnauthorized = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            statusCode: 401,
            message: 'Unauthorized',
            error: 'Unauthorized',
          }),
          { status: 401, headers: { 'content-type': 'application/json' } }
        )
      )
    )
    const client = createHttpClient({
      baseURL: 'http://example.test',
      getHeaders: () => ({}),
      onUnauthorized,
    })

    await expect(client.get('/protected')).rejects.toMatchObject({
      statusCode: 401,
    })
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })
})

describe('createHttpClient error bodies', () => {
  const client = createHttpClient({
    baseURL: 'http://example.test',
    getHeaders: () => ({}),
  })

  function answer(body: string, status: number, contentType: string) {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(body, {
          status,
          headers: { 'content-type': contentType },
        })
      )
    )
  }

  async function getError(): Promise<ApiError> {
    const error: unknown = await client.get('/thing').catch((e: unknown) => e)
    if (!(error instanceof ApiError)) throw new Error('Expected an ApiError')

    return error
  }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should read the code and the wrong fields of problem details', async () => {
    const errors = [{ field: 'displayName', reason: 'REQUIRED' }]
    answer(
      JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
      400,
      'application/problem+json; charset=utf-8'
    )

    const error = await getError()

    expect(error.statusCode).toBe(400)
    expect(error.code).toBe('VALIDATION_FAILED')
    expect(error.fieldErrors).toEqual(errors)
    expect(error.isValidationError).toBe(false)
  })

  it.each([
    ['null', null],
    ['an object', { displayName: 'REQUIRED' }],
    ['items of another shape', ['displayName', null, { field: 'about' }]],
  ])('should have no wrong fields when errors is %s', async (_, errors) => {
    answer(
      JSON.stringify({ code: 'VALIDATION_FAILED', errors }),
      400,
      'application/problem+json'
    )

    expect((await getError()).fieldErrors).toEqual([])
  })

  it('should read the code and the message of a proxy error', async () => {
    answer(
      JSON.stringify({ code: 'UPSTREAM_UNAVAILABLE', message: 'Unavailable' }),
      502,
      'application/json'
    )

    const error = await getError()

    expect(error.code).toBe('UPSTREAM_UNAVAILABLE')
    expect(error.message).toBe('Unavailable')
  })

  it('should keep the fields of a core-api error and have no code', async () => {
    answer(
      JSON.stringify({
        statusCode: 400,
        message: ['Title is required'],
        error: 'Bad Request',
      }),
      400,
      'application/json'
    )

    const error = await getError()

    expect(error).toMatchObject({
      message: 'Title is required',
      errorCode: 'Bad Request',
      validationMessages: ['Title is required'],
      isValidationError: true,
      code: null,
      fieldErrors: [],
    })
  })

  it('should have no code when the body is plain text', async () => {
    answer('Bad gateway', 502, 'text/html')

    expect(await getError()).toMatchObject({
      message: 'An error occurred',
      code: null,
      fieldErrors: [],
    })
  })
})

describe('createHttpClient Retry-After', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['20', 20],
    ['0', 0],
    [null, null],
    ['Fri, 01 Jan 2027 10:00:00 GMT', null],
    ['-5', null],
  ])('should read %s as %s seconds', async (header, seconds) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json(
          { code: 'RATE_LIMITED' },
          {
            status: 429,
            headers: header === null ? {} : { 'Retry-After': header },
          }
        )
      )
    )
    const client = createHttpClient({ baseURL: '', getHeaders: () => ({}) })

    await expect(client.get('/v1/partners')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      retryAfterSeconds: seconds,
    })
  })
})
