const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MONTH = 30 * DAY
const YEAR = 365 * DAY

const UNITS: readonly { unit: Intl.RelativeTimeFormatUnit; ms: number }[] = [
  { unit: 'year', ms: YEAR },
  { unit: 'month', ms: MONTH },
  { unit: 'day', ms: DAY },
  { unit: 'hour', ms: HOUR },
  { unit: 'minute', ms: MINUTE },
]

const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * Past time relative to `now` in the design's style: "Just now", "5 minutes ago", "2 hours ago",
 * "Yesterday", "3 days ago". Future times (clock skew) read as "Just now".
 */
export function formatRelativeTime(value: Date, now: Date): string {
  const elapsed = now.getTime() - value.getTime()
  const match = UNITS.find(({ ms }) => elapsed >= ms)
  if (match === undefined) return 'Just now'
  return upperFirst(formatter.format(-Math.floor(elapsed / match.ms), match.unit))
}
