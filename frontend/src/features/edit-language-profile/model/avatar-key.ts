// The pattern of `avatarKey` in the OpenAPI document of social-chat.
const AVATAR_KEY_PATTERN =
  /^(images|avatars)\/[A-Za-z0-9_-]{1,100}[.][a-z0-9]{1,10}$/

/**
 * The avatar of the account as social-chat accepts it. An account created with Google can have
 * an external address; that one is not sent, because other people's browsers would load it.
 */
export function toAvatarKey(avatar: string | null | undefined): string | null {
  return avatar && AVATAR_KEY_PATTERN.test(avatar) ? avatar : null
}
