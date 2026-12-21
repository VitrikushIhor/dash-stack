/**
 * `localStorage` keys that hold what one staff member opened. They are removed when the session
 * ends, so the next person on the same browser does not see them. Theme and palette are not here:
 * they belong to the browser, not to the account.
 */
export const SESSION_STORAGE_KEYS = {
  recentlyOpened: 'am.recentlyOpened',
} as const

export function clearSessionStorage(window: Window | null | undefined): void {
  try {
    const storage = window?.localStorage
    Object.values(SESSION_STORAGE_KEYS).forEach((key) => storage?.removeItem(key))
  } catch {
    // Storage is blocked: nothing was written there either.
  }
}
