/** The limits of `ProfileRequest` in social-chat. Lengths are in Unicode code points. */
export const LANGUAGE_PROFILE_LIMITS = {
  displayName: 80,
  about: 300,
  nativeLanguages: 3,
  interests: 8,
} as const

export function countCharacters(text: string): number {
  return [...text.trim()].length
}
