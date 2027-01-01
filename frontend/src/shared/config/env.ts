import { envSchema } from './env.schema'
import type { FrontendEnv } from './env.types'

export function parseFrontendEnv(input: Record<string, unknown>): FrontendEnv {
  const parsed = envSchema.safeParse(input)
  if (!parsed.success) throw new Error('Invalid environment variables')
  return parsed.data
}

// Next.js puts a public variable into the browser bundle only where its full name is
// written. The browser has no `process.env` object, so without these lines the values
// would be missing there.
export const env = parseFrontendEnv({
  ...process.env,
  NEXT_PUBLIC_SOCIAL_CHAT_ENABLED: process.env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED,
  NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL: process.env.NEXT_PUBLIC_SOCIAL_CHAT_HUB_URL,
})
