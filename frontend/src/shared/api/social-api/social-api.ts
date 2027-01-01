import { createHttpClient } from '../http/http-core'
import { redirectToSignIn } from '../http/redirect-to-sign-in'

/** Browser client of social-chat. Paths start with `/v1`. */
export const socialApi = createHttpClient({
  baseURL: '/api/social',
  getHeaders: () => ({}),
  onUnauthorized: redirectToSignIn,
})
