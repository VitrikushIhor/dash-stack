import { cookies } from 'next/headers'
import 'server-only'
import { env } from '@/shared/config/env'
import { COOKIE_CONFIG } from '@/shared/lib/session-cookies'
import { createHttpClient } from '../http/http-core'
import { PROXY_ERROR_CONFIG } from '../proxy/errors/proxy-error-config'
import { proxyErrorResponse } from '../proxy/errors/proxy-errors'
import { fetchSocialChat } from '../proxy/social-chat/fetch-social-chat'

/**
 * Server Component client of social-chat, with the same paths as `socialApi`.
 * It calls the service directly, with the service token of the signed-in person.
 * While chat is off every request fails here, without a call to core-api or social-chat.
 */
export const socialServerApi = createHttpClient({
  baseURL: '',
  getHeaders: () => ({}),
  fetch: async (path, { headers, signal, ...init }) => {
    if (!env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED) {
      return proxyErrorResponse(PROXY_ERROR_CONFIG.UPSTREAM_UNAVAILABLE)
    }
    const store = await cookies()

    return fetchSocialChat({
      path,
      accessToken: store.get(COOKIE_CONFIG.ACCESS_TOKEN.name)?.value,
      requestId: crypto.randomUUID(),
      init: {
        ...init,
        headers: Object.fromEntries(new Headers(headers)),
      },
      signal: signal ?? undefined,
    })
  },
})
