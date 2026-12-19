/** The signed-in staff account shown in the sidebar footer (design README "Shell and navigation"). */
export type StaffAccount = { displayName: string }

/**
 * What `GET /api/me` gives the shell: the footer account and the user's own ID, which the roles
 * screen uses for the "You" marker and the own-role revoke warning (m17, m18).
 */
export type AccountProfile = { account: StaffAccount | null; userId: string | null }

function readText(body: Record<string, unknown>, field: string): string | null {
  const value = body[field]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

/**
 * Reads `GET /api/me` (the main app's profile endpoint) into the footer account. The name follows
 * the main app's `getUserDisplayName`: first and last name, the first name alone, then the email.
 * Returns `null` when the body has none of them.
 */
export function toStaffAccount(body: unknown): StaffAccount | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  const record = body as Record<string, unknown>
  const firstName = readText(record, 'firstName')
  const lastName = readText(record, 'lastName')
  const email = readText(record, 'email')
  if (firstName && lastName) return { displayName: `${firstName} ${lastName}` }
  const displayName = firstName ?? email
  return displayName === null ? null : { displayName }
}

/** The `id` of `GET /api/me`, or `null` when the body has none. */
export function readUserId(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  return readText(body as Record<string, unknown>, 'id')
}

export function toAccountProfile(body: unknown): AccountProfile {
  return { account: toStaffAccount(body), userId: readUserId(body) }
}
