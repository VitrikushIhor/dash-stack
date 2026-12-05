import { type NextRequest, NextResponse } from 'next/server'
import {
  PROXY_ERROR_CONFIG,
  type ProxyRequestContext,
  buildProxyResponse,
  createProxyRequestContext,
  fetchUpstream,
  handleUnauthorizedResponse,
  isTrustedMutation,
  proxyErrorResponse,
} from '@/shared/api/proxy'
import { env } from '@/shared/config/env'

const BACKEND_URL = env.API_URL ?? 'http://localhost:8000'

function unauthorizedResponse(): Response {
  return Response.json(
    {
      code: 'UNAUTHORIZED',
      message: 'Your session is no longer valid. Sign in again to continue.',
    },
    { status: 401 }
  )
}

async function sendGraphqlRequest(
  request: NextRequest,
  context: ProxyRequestContext
): Promise<Response> {
  const response = await fetchUpstream(
    `${BACKEND_URL}/graphql`,
    {
      method: 'POST',
      headers: {
        ...context.headers,
        'Cache-Control': 'no-store',
        ...Object.fromEntries(
          ['user-agent', 'purpose', 'sec-purpose', 'x-real-ip'].flatMap(
            (name) => {
              const value = request.headers.get(name)
              return value === null ? [] : [[name, value]]
            }
          )
        ),
      },
      body: context.body,
      cache: 'no-store',
    },
    request.signal
  )
  return (await isExpiredAccessTokenError(response))
    ? unauthorizedResponse()
    : response
}

async function isExpiredAccessTokenError(response: Response): Promise<boolean> {
  if (response.status !== 200) return false
  try {
    const payload: unknown = await response.clone().json()
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('errors' in payload)
    )
      return false
    const errors: unknown = Reflect.get(payload, 'errors')
    if (!Array.isArray(errors)) return false
    if (errors.length === 0) return false
    const data: unknown = Reflect.get(payload, 'data')
    if (
      data !== undefined &&
      data !== null &&
      (typeof data !== 'object' ||
        Object.values(data).some((value) => value !== null))
    )
      return false
    return errors.every((error: unknown) => {
      if (typeof error !== 'object' || error === null) return false
      const message: unknown = Reflect.get(error, 'message')
      const extensions: unknown = Reflect.get(error, 'extensions')
      return (
        (message === 'Invalid access token' || message === 'Unauthorized') &&
        typeof extensions === 'object' &&
        extensions !== null &&
        Reflect.get(extensions, 'code') === 'UNAUTHORIZED'
      )
    })
  } catch {
    return false
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  if (!isTrustedMutation(request)) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.CSRF_FORBIDDEN, {
      'Cache-Control': 'no-store',
    })
  }

  const prepared = await createProxyRequestContext(request, ['graphql'])
  if (!prepared.ok) return prepared.response

  const { context } = prepared
  try {
    const response =
      context.refreshToken && !context.headers.Authorization
        ? unauthorizedResponse()
        : await sendGraphqlRequest(request, context)
    const session = await handleUnauthorizedResponse(
      request,
      context,
      response,
      sendGraphqlRequest
    )
    return buildProxyResponse(
      session.response,
      context.requestId,
      session.cookiesToSet,
      session.cookiesToDelete
    )
  } catch {
    return NextResponse.json(
      {
        code: 'UPSTREAM_UNAVAILABLE',
        message: 'Learning service is temporarily unavailable.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
