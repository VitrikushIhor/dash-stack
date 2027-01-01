import { cookies } from 'next/headers'
import 'server-only'
import { COOKIE_CONFIG } from '@/shared/lib/session-cookies'
import { createHttpClient } from '../http/http-core'
import { fetchSocialChat } from '../proxy/social-chat/fetch-social-chat'

/**
 * Server Component client of social-chat, with the same paths as `socialApi`.
 * It calls the service directly, with the service token of the signed-in person.
 */
export const socialServerApi = createHttpClient({
  baseURL: '',
  getHeaders: () => ({}),
  fetch: async (path, { headers, signal, ...init }) => {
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
