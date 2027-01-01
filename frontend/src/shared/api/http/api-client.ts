import { createHttpClient } from './http-core'
import { redirectToSignIn } from './redirect-to-sign-in'

/**
 * Browser client. Calls same-origin `/api/proxy/*`, so cookies are sent
 * automatically — no `credentials: 'include'` needed (same-origin request).
 */
export const api = createHttpClient({
  baseURL: '/api/proxy',
  getHeaders: () => ({}), // auth cookie travels automatically, same-origin
  onUnauthorized: redirectToSignIn,
})
