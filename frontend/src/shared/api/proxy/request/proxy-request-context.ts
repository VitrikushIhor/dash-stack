import { cookies } from 'next/headers'
import type { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { HTTP_METHODS } from '@/shared/api/http-methods'
import { COOKIE_CONFIG } from '@/shared/lib/session-cookies'
import { PROXY_ERROR_CONFIG } from '../errors/proxy-error-config'
import { proxyErrorResponse } from '../errors/proxy-errors'
import type {
  ProxyRequestContext,
  ProxyRequestPreparation,
} from '../proxy.types'
import { BODY_LESS_PROXY_METHODS } from './proxy-method-groups'
import { maxRequestBodyBytes, readBoundedBody } from './proxy-request'

const TOPIC_MEDIA_TICKET = {
  REQUEST_HEADER: 'x-learning-topic-ticket',
  FORWARDED_HEADER: 'X-Learning-Topic-Ticket',
  MAX_LENGTH: 4_096,
} as const

// Only `GET learning/topics/:topicId/media/:assetId` may forward the topic ticket.
function isTopicMediaReadPath(path: readonly string[]): boolean {
  const [scope, resource, topicId, media, assetId, ...rest] = path
  return [
    scope === 'learning',
    resource === 'topics',
    Boolean(topicId),
    media === 'media',
    Boolean(assetId),
    rest.length === 0,
  ].every(Boolean)
}

function topicMediaTicketFor(
  req: NextRequest,
  normalizedPath: readonly string[]
): string | null {
  if (req.method !== HTTP_METHODS.GET || !isTopicMediaReadPath(normalizedPath))
    return null
  const ticket = req.headers.get(TOPIC_MEDIA_TICKET.REQUEST_HEADER)
  return ticket && ticket.length <= TOPIC_MEDIA_TICKET.MAX_LENGTH
    ? ticket
    : null
}

export async function createProxyRequestContext(
  req: NextRequest,
  normalizedPath: string[]
): Promise<ProxyRequestPreparation> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_CONFIG.ACCESS_TOKEN.name)?.value
  const refreshToken = cookieStore.get(COOKIE_CONFIG.REFRESH_TOKEN.name)?.value
  const contentType = req.headers.get('content-type')
  const accept = req.headers.get('accept')
  const requestId = randomUUID()

  const headers: Record<string, string> = {
    'X-Request-Id': requestId,
    ...(contentType && { 'Content-Type': contentType }),
    Accept: accept ?? 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  }

  const topicMediaTicket = topicMediaTicketFor(req, normalizedPath)
  if (topicMediaTicket)
    headers[TOPIC_MEDIA_TICKET.FORWARDED_HEADER] = topicMediaTicket

  let body: ArrayBuffer | undefined

  if (!BODY_LESS_PROXY_METHODS.includes(req.method)) {
    let buffer: ArrayBuffer | null

    try {
      buffer = await readBoundedBody(
        req,
        maxRequestBodyBytes(normalizedPath, req.method, contentType)
      )
    } catch {
      return {
        ok: false,
        response: proxyErrorResponse(PROXY_ERROR_CONFIG.INVALID_REQUEST_BODY),
      }
    }

    if (buffer === null) {
      return {
        ok: false,
        response: proxyErrorResponse(PROXY_ERROR_CONFIG.PAYLOAD_TOO_LARGE),
      }
    }

    if (buffer.byteLength > 0) body = buffer
  }

  const context: ProxyRequestContext = {
    normalizedPath,
    search: req.nextUrl.search,
    requestId,
    refreshToken,
    headers,
    body,
  }

  return { ok: true, context }
}
