import { type PlatformRole } from '../model'

export const ROLE_BADGE_CLASSES = {
  PLATFORM_ADMIN: 'bg-primary/4 text-primary',
  SENIOR_MODERATOR: 'bg-success/10 text-success-foreground',
  MODERATOR: 'bg-muted text-foreground',
} as const satisfies Record<PlatformRole, string>
