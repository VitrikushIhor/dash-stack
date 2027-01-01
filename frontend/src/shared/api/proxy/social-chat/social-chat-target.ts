import type { NextRequest } from 'next/server'
import { encodePath } from '../proxy-upstream'
import type { ProxyRequestContext, ProxyTarget } from '../proxy.types'
import { fetchSocialChat } from './fetch-social-chat'

const API_VERSION_SEGMENT = 'v1'
const BEARER_PREFIX = 'Bearer '
const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key'

// Everything the browser may call is under /v1. The hub and health checks are not.
function isAllowedPath([version, ...resource]: readonly string[]): boolean {
  return version === API_VERSION_SEGMENT && resource.length > 0
}

function sendRequest(
  req: NextRequest,
  context: ProxyRequestContext
): Promise<Response> {
  const { Authorization: authorization, ...headers } = context.headers
  const idempotencyKey = req.headers.get(IDEMPOTENCY_KEY_HEADER)

  return fetchSocialChat({
    path: `/${encodePath(context.normalizedPath)}${context.search}`,
    accessToken: authorization?.slice(BEARER_PREFIX.length),
    requestId: context.requestId,
    init: {
      method: req.method,
      headers: {
        ...headers,
        ...(idempotencyKey && { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey }),
      },
      body: context.body,
    },
    signal: req.signal,
  })
}

export const SOCIAL_CHAT_TARGET: ProxyTarget = {
  isAllowedPath,
  sendRequest,
  responsePolicy: { forwardsCookies: false, extraHeaders: ['Retry-After'] },
}
