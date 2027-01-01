import type { NextRequest } from 'next/server'
import { PROXY_ERROR_CONFIG } from './errors/proxy-error-config'
import { proxyErrorResponse } from './errors/proxy-errors'
import { CORE_API_RESPONSE_POLICY, buildProxyResponse } from './proxy-response'
import { handleUnauthorizedResponse } from './proxy-session'
import { sendUpstreamRequest } from './proxy-upstream'
import type { ProxyTarget } from './proxy.types'
import {
  BODY_LIMITS,
  isTrustedMutation,
  normalizePath,
} from './request/proxy-request'
import { createProxyRequestContext } from './request/proxy-request-context'
import { isTopicMediaRead } from './request/topic-media-route'

const CORE_API_TARGET: ProxyTarget = {
  isAllowedPath: () => true,
  sendRequest: sendUpstreamRequest,
  responsePolicy: CORE_API_RESPONSE_POLICY,
}

function responseBodyLimitFor(
  method: string,
  path: readonly string[]
): number | undefined {
  return isTopicMediaRead(method, path)
    ? BODY_LIMITS.LEARNING_TOPIC_MEDIA_RESPONSE
    : undefined
}

export async function forwardProxyRequestFacade(
  req: NextRequest,
  path: string[],
  target: ProxyTarget = CORE_API_TARGET
) {
  if (!isTrustedMutation(req)) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.CSRF_FORBIDDEN, {
      'Cache-Control': 'no-store',
    })
  }

  const normalizedPath = normalizePath(path)
  if (!normalizedPath || !target.isAllowedPath(normalizedPath)) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.INVALID_PATH)
  }

  const prepared = await createProxyRequestContext(req, normalizedPath)
  if (!prepared.ok) return prepared.response

  const { context } = prepared
  let response: Response

  try {
    response = await target.sendRequest(req, context)
  } catch {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.UPSTREAM_UNAVAILABLE)
  }

  const session = await handleUnauthorizedResponse(
    req,
    context,
    response,
    target.sendRequest
  )
  return buildProxyResponse(
    session.response,
    context.requestId,
    session.cookiesToSet,
    session.cookiesToDelete,
    responseBodyLimitFor(req.method, context.normalizedPath),
    target.responsePolicy
  )
}
