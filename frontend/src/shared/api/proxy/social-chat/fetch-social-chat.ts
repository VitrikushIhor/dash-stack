import { env } from '@/shared/config/env'
import {
  SERVICE_TOKEN_STATUS,
  getServiceToken,
  replaceRejectedServiceToken,
} from '@/shared/lib/service-token-cache'
import { PROXY_ERROR_CONFIG } from '../errors/proxy-error-config'
import { proxyErrorResponse } from '../errors/proxy-errors'
import { fetchUpstream } from '../proxy-upstream'
import { issueServiceToken } from './issue-service-token'

const SOCIAL_CHAT_URL = env.SOCIAL_CHAT_URL ?? 'http://localhost:8100'

type SocialChatRequest = {
  /** Path with the search part, such as `/v1/me/profile` */
  path: string
  accessToken: string | undefined
  requestId: string
  init: RequestInit & { headers: Record<string, string> }
  signal?: AbortSignal
}

/**
 * Calls social-chat with the service token of the person who owns this access token.
 * `401` in the answer means that the person is signed out; only core-api decides that.
 */
export async function fetchSocialChat({
  path,
  accessToken,
  requestId,
  init,
  signal,
}: SocialChatRequest): Promise<Response> {
  if (!accessToken) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.UNAUTHENTICATED)
  }

  const issued = await getServiceToken(accessToken, () =>
    issueServiceToken(accessToken, requestId)
  )
  if (issued.status === SERVICE_TOKEN_STATUS.UNAUTHENTICATED) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.UNAUTHENTICATED)
  }
  if (issued.status === SERVICE_TOKEN_STATUS.UNAVAILABLE) {
    return proxyErrorResponse(PROXY_ERROR_CONFIG.UPSTREAM_UNAVAILABLE)
  }

  const response = await fetchUpstream(
    `${SOCIAL_CHAT_URL}${path}`,
    {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${issued.token}` },
    },
    signal
  )
  if (response.status !== 401) return response

  // social-chat rejects a good token while it has no public keys. A 401 from here
  // would sign the person out, and only core-api may decide that.
  await response.body?.cancel()
  replaceRejectedServiceToken(accessToken)
  return proxyErrorResponse(PROXY_ERROR_CONFIG.UPSTREAM_UNAVAILABLE)
}
