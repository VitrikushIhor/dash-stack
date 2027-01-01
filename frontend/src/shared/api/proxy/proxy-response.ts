import { NextResponse } from 'next/server'
import { COOKIE_CONFIG } from '@/shared/lib/session-cookies'
import { PROXY_ERROR_CONFIG } from './errors/proxy-error-config'
import { proxyErrorResponse } from './errors/proxy-errors'
import type { PendingCookie, ProxyResponsePolicy } from './proxy.types'
import { readBoundedBody } from './request/proxy-request'

const AUTH_COOKIE_NAMES = new Set<string>([
  COOKIE_CONFIG.ACCESS_TOKEN.name,
  COOKIE_CONFIG.REFRESH_TOKEN.name,
])

export const CORE_API_RESPONSE_POLICY: ProxyResponsePolicy = {
  forwardsCookies: true,
  extraHeaders: [],
}

const NO_CONTENT_STATUS = 204
const TOO_LARGE = Symbol('proxy-response-too-large')

function setBaseProxyHeaders(headers: Headers, requestId: string): void {
  headers.set('Cache-Control', 'no-store')
  headers.set('X-Request-Id', requestId)
  headers.set('X-Content-Type-Options', 'nosniff')
}

async function readProxyResponseBody(
  res: Response,
  maxBytes: number | undefined
): Promise<ArrayBuffer | null | typeof TOO_LARGE> {
  if (res.status === NO_CONTENT_STATUS) return null
  if (maxBytes === undefined) return res.arrayBuffer()
  return (await readBoundedBody(res, maxBytes)) ?? TOO_LARGE
}

function payloadTooLargeResponse(
  requestId: string,
  upstreamHeaders: Headers
): NextResponse {
  const headers = new Headers()
  setBaseProxyHeaders(headers, requestId)
  for (const cookie of upstreamHeaders.getSetCookie()) {
    headers.append('set-cookie', cookie)
  }
  return proxyErrorResponse(PROXY_ERROR_CONFIG.PAYLOAD_TOO_LARGE, headers)
}

function copyExtraHeaders(
  from: Headers,
  to: Headers,
  names: readonly string[]
): void {
  for (const name of names) {
    const value = from.get(name)
    if (value !== null) to.set(name, value)
  }
}

// Auth cookies are exclusively owned by this proxy layer.
function copyNonAuthCookies(from: Headers, to: Headers): void {
  for (const cookie of from.getSetCookie()) {
    const cookieName = cookie.split('=', 1)[0]

    if (!AUTH_COOKIE_NAMES.has(cookieName)) {
      to.append('set-cookie', cookie)
    }
  }
}

export async function buildProxyResponse(
  res: Response,
  requestId: string,
  cookiesToSet: PendingCookie[],
  cookiesToDelete: string[],
  maxResponseBodyBytes?: number,
  policy: ProxyResponsePolicy = CORE_API_RESPONSE_POLICY
): Promise<NextResponse> {
  const resHeaders = new Headers()
  const resContentType = res.headers.get('content-type')

  if (resContentType) {
    resHeaders.set('Content-Type', resContentType)
  }

  const resContentDisposition = res.headers.get('content-disposition')

  if (resContentDisposition) {
    resHeaders.set('Content-Disposition', resContentDisposition)
  }

  setBaseProxyHeaders(resHeaders, requestId)

  copyExtraHeaders(res.headers, resHeaders, policy.extraHeaders)
  if (policy.forwardsCookies) copyNonAuthCookies(res.headers, resHeaders)

  const body = await readProxyResponseBody(res, maxResponseBodyBytes)
  const response =
    body === TOO_LARGE
      ? payloadTooLargeResponse(requestId, resHeaders)
      : new NextResponse(body, { status: res.status, headers: resHeaders })

  // Apply pending cookie operations explicitly on the response
  for (const pending of cookiesToSet) {
    response.cookies.set(pending.name, pending.value, pending.options)
  }
  for (const name of cookiesToDelete) {
    response.cookies.delete(name)
  }

  return response
}
