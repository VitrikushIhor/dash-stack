import type { NextRequest } from 'next/server'
import { env } from '@/shared/config/env'
import {
  SERVICE_TOKEN_STATUS,
  getServiceToken,
  replaceRejectedServiceToken,
} from '@/shared/lib/service-token-cache'
import { PROXY_ERROR_CONFIG } from '../errors/proxy-error-config'
import { proxyErrorResponse } from '../errors/proxy-errors'
import { encodePath, fetchUpstream } from '../proxy-upstream'
import type { ProxyRequestContext, ProxyTarget } from '../proxy.types'
import { issueServiceToken } from './issue-service-token'

const SOCIAL_CHAT_URL = env.SOCIAL_CHAT_URL ?? 'http://localhost:8100'
const API_VERSION_SEGMENT = 'v1'
const BEARER_PREFIX = 'Bearer '
const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key'

// Everything the browser may call is under /v1. The hub and health checks are not.
function isAllowedPath([version, ...resource]: readonly string[]): boolean {
  return version === API_VERSION_SEGMENT && resource.length > 0
}

async function sendRequest(
  req: NextRequest,
  context: ProxyRequestContext
): Promise<Response> {
  const { Authorization: authorization, ...headers } = context.headers
  if (!authorization) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.UNAUTHENTICATED)
  }

  const accessToken = authorization.slice(BEARER_PREFIX.length)
  const issued = await getServiceToken(accessToken, () =>
    issueServiceToken(accessToken, context.requestId)
  )
  if (issued.status === SERVICE_TOKEN_STATUS.UNAUTHENTICATED) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.UNAUTHENTICATED)
  }
  if (issued.status === SERVICE_TOKEN_STATUS.UNAVAILABLE) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.UPSTREAM_UNAVAILABLE)
  }

  const idempotencyKey = req.headers.get(IDEMPOTENCY_KEY_HEADER)
  const response = await fetchUpstream(
    `${SOCIAL_CHAT_URL}/${encodePath(context.normalizedPath)}${context.search}`,
    {
      method: req.method,
      headers: {
        ...headers,
        ...(idempotencyKey && { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey }),
        Authorization: `${BEARER_PREFIX}${issued.token}`,
      },
      body: context.body,
    },
    req.signal
  )
  if (response.status !== 401) return response

  // social-chat rejects a good token while it has no public keys. A 401 from this route
  // would sign the person out, and only core-api may decide that.
  await response.body?.cancel()
  replaceRejectedServiceToken(accessToken)
  return proxyErrorResponse(PROXY_ERROR_CONFIG.UPSTREAM_UNAVAILABLE)
}

export const SOCIAL_CHAT_TARGET: ProxyTarget = {
  isAllowedPath,
  sendRequest,
  responsePolicy: { forwardsCookies: false, extraHeaders: ['Retry-After'] },
}
