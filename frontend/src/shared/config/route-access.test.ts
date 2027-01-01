import { afterEach, describe, expect, it } from 'vitest'
import { env } from './env'
import { isProtectedPath } from './route-access'

const CHAT_PATHS = ['/partners', '/partners/me', '/chat', '/chat/42']

describe('isProtectedPath', () => {
  afterEach(() => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
  })

  it.each(CHAT_PATHS)('should protect %s when chat is on', (path) => {
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true

    expect(isProtectedPath(path)).toBe(true)
  })

  it.each(CHAT_PATHS)(
    'should leave %s to the 404 page when chat is off',
    (path) => {
      expect(isProtectedPath(path)).toBe(false)
    }
  )

  it.each(['/partnership', '/chatter'])(
    'should not protect the similar path %s',
    (path) => {
      env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true

      expect(isProtectedPath(path)).toBe(false)
    }
  )
})
