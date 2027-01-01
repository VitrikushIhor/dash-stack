import type { ActivityRange } from '@/shared/api/social-api'

export const ACTIVITY_LABELS: Record<ActivityRange, string> = {
  TODAY: 'Active today',
  THIS_WEEK: 'Active this week',
  EARLIER: 'Active earlier',
}
