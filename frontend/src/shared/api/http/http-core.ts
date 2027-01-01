import { HTTP_METHODS } from '@/shared/api/http-methods'
import type { ApiErrorResponse, RequestOptions } from '../types'
import { ApiError, extractErrorMessage } from './api-error'

export interface HttpClientConfig {
  baseURL: string
  /** Resolves auth/context headers per-request (sync on client, async on server via cookies()) */
  getHeaders: () => Promise<Record<string, string>> | Record<string, string>
  /** Hook fired on 401 — e.g. redirect on client, throw/redirect on server */
  onUnauthorized?: () => void
  onResponse?: (response: Response) => Promise<void> | void
  /** Replaces the global fetch, for a server that needs its own credentials */
  fetch?: (url: string, init: RequestInit) => Promise<Response>
}

const JSON_CONTENT_TYPES = ['application/json', 'application/problem+json']

function buildQueryString(params?: RequestOptions['params']): string {
  if (!params) return ''
  const searchParams = new URLSearchParams()

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) searchParams.append(key, String(value))
  })
  const str = searchParams.toString()

  return str ? `?${str}` : ''
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null
  const contentType = response.headers.get('content-type') ?? ''

  return JSON_CONTENT_TYPES.some((type) => contentType.includes(type))
    ? response.json()
    : response.text()
}

/** Reads `Retry-After` in seconds. The other form of the header, a date, counts as missing. */
function readRetryAfter(response: Response): number | null {
  const value = response.headers.get('retry-after')

  return value && /^\d+$/.test(value) ? Number(value) : null
}

/**
 * Factory that produces an isomorphic-shaped HTTP client.
 * Both the browser client and the server client wrap this — only
 * `getHeaders` (auth source) and `baseURL` differ between them.
 */
export function createHttpClient(config: HttpClientConfig) {
  async function request<T, TBody = unknown>(
    endpoint: string,
    options: RequestOptions<TBody> = {}
  ): Promise<T> {
    const {
      method = HTTP_METHODS.GET,
      body,
      params,
      headers: customHeaders,
      skipAuth,
      suppressUnauthorizedHandler,
      cache,
      next,
      signal,
    } = options

    const isFormData = body instanceof FormData
    const baseHeaders = skipAuth ? {} : await config.getHeaders()

    const headers: Record<string, string> = {
      ...(!isFormData && { 'Content-Type': 'application/json' }),
      ...baseHeaders,
      ...customHeaders,
    }

    const normalizedEndpoint = endpoint.startsWith('/')
      ? endpoint
      : `/${endpoint}`

    let requestBody: BodyInit | undefined = undefined

    if (body) {
      requestBody = isFormData ? (body as FormData) : JSON.stringify(body)
    }

    const send = config.fetch ?? fetch
    const response = await send(
      `${config.baseURL}${normalizedEndpoint}${buildQueryString(params)}`,
      {
        method,
        headers,
        body: requestBody,
        cache,
        next,
        signal,
      }
    )

    await config.onResponse?.(response)

    if (response.status === 401 && !suppressUnauthorizedHandler) {
      config.onUnauthorized?.()
    }

    const data = await parseBody(response)

    if (!response.ok) {
      const raw = data as ApiErrorResponse | null

      throw new ApiError(
        response.status,
        extractErrorMessage(raw),
        raw,
        readRetryAfter(response)
      )
    }

    return data as T
  }

  return {
    request,
    get: <T>(
      endpoint: string,
      options?: Omit<RequestOptions, 'method' | 'body'>
    ) => request<T>(endpoint, { ...options, method: HTTP_METHODS.GET }),
    post: <T, TBody = unknown>(
      endpoint: string,
      body?: TBody,
      options?: Omit<RequestOptions<TBody>, 'method' | 'body'>
    ) =>
      request<T, TBody>(endpoint, {
        ...options,
        method: HTTP_METHODS.POST,
        body,
      }),
    put: <T, TBody = unknown>(
      endpoint: string,
      body?: TBody,
      options?: Omit<RequestOptions<TBody>, 'method' | 'body'>
    ) =>
      request<T, TBody>(endpoint, {
        ...options,
        method: HTTP_METHODS.PUT,
        body,
      }),
    patch: <T, TBody = unknown>(
      endpoint: string,
      body?: TBody,
      options?: Omit<RequestOptions<TBody>, 'method' | 'body'>
    ) =>
      request<T, TBody>(endpoint, {
        ...options,
        method: HTTP_METHODS.PATCH,
        body,
      }),
    delete: <T>(endpoint: string, options?: Omit<RequestOptions, 'method'>) =>
      request<T>(endpoint, { ...options, method: HTTP_METHODS.DELETE }),
  }
}

export type HttpClient = ReturnType<typeof createHttpClient>
