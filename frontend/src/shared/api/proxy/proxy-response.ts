import { NextResponse } from 'next/server'
import { COOKIE_CONFIG } from '@/shared/lib/session-cookies'
import { PROXY_ERROR_CONFIG } from './errors/proxy-error-config'
import { proxyErrorResponse } from './errors/proxy-errors'
import type { PendingCookie } from './proxy.types'

const AUTH_COOKIE_NAMES = new Set<string>([
  COOKIE_CONFIG.ACCESS_TOKEN.name,
  COOKIE_CONFIG.REFRESH_TOKEN.name,
])

export async function buildProxyResponse(
  res: Response,
  requestId: string,
  cookiesToSet: PendingCookie[],
  cookiesToDelete: string[],
  maxResponseBodyBytes?: number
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

  resHeaders.set('Cache-Control', 'no-store')
  resHeaders.set('X-Request-Id', requestId)
  resHeaders.set('X-Content-Type-Options', 'nosniff')

  // Forward non-auth upstream Set-Cookie headers individually.
  // Auth cookies are exclusively owned by this proxy layer.
  for (const cookie of res.headers.getSetCookie()) {
    const cookieName = cookie.split('=', 1)[0]

    if (!AUTH_COOKIE_NAMES.has(cookieName)) {
      resHeaders.append('set-cookie', cookie)
    }
  }

  let response: NextResponse
  if (res.status === 204) {
    response = new NextResponse(null, {
      status: res.status,
      headers: resHeaders,
    })
  } else if (maxResponseBodyBytes === undefined) {
    response = new NextResponse(await res.arrayBuffer(), {
      status: res.status,
      headers: resHeaders,
    })
  } else {
    const data = await readBoundedResponseBody(res, maxResponseBodyBytes)
    if (data === null) {
      const errorHeaders = new Headers({
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
        'X-Content-Type-Options': 'nosniff',
      })
      for (const cookie of resHeaders.getSetCookie()) {
        errorHeaders.append('set-cookie', cookie)
      }
      response = proxyErrorResponse(
        PROXY_ERROR_CONFIG.PAYLOAD_TOO_LARGE,
        errorHeaders
      )
    } else {
      response = new NextResponse(data, {
        status: res.status,
        headers: resHeaders,
      })
    }
  }

  // Apply pending cookie operations explicitly on the response
  for (const pending of cookiesToSet) {
    response.cookies.set(pending.name, pending.value, pending.options)
  }
  for (const name of cookiesToDelete) {
    response.cookies.delete(name)
  }

  return response
}

async function readBoundedResponseBody(
  res: Response,
  maxBytes: number
): Promise<ArrayBuffer | null> {
  const declaredLength = res.headers.get('content-length')
  if (declaredLength !== null) {
    const length = Number(declaredLength)
    if (!/^\d+$/u.test(declaredLength) || !Number.isSafeInteger(length)) {
      await res.body?.cancel()
      return null
    }
    if (length > maxBytes) {
      await res.body?.cancel()
      return null
    }
  }

  if (!res.body) return new ArrayBuffer(0)

  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const data = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    data.set(chunk, offset)
    offset += chunk.byteLength
  }
  return data.buffer
}
