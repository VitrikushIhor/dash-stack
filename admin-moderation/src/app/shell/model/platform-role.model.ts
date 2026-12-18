/** Platform roles from `myLearningPlatformRole` (logic map §1). An account has at most one. */
export const PLATFORM_ROLES = ['MODERATOR', 'SENIOR_MODERATOR', 'PLATFORM_ADMIN'] as const

export type PlatformRole = (typeof PLATFORM_ROLES)[number]

/** Badge copy in the sidebar footer (design README "Shell and navigation"). */
export const PLATFORM_ROLE_LABELS: Record<PlatformRole, string> = {
  MODERATOR: 'Moderator',
  SENIOR_MODERATOR: 'Senior moderator',
  PLATFORM_ADMIN: 'Platform administrator',
}

export function isPlatformRole(value: unknown): value is PlatformRole {
  return PLATFORM_ROLES.some((role) => role === value)
}
