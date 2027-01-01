import { roundUpToMinute } from '@/shared/lib'

const LOCALE = 'en-GB'

/**
 * The end of the daily limit in the time zone of the browser, such as "tomorrow at 09:40". It is at
 * most 24 hours away.
 */
export function formatNextAttempt(nextAttemptAt: string): string {
  const moment = roundUpToMinute(nextAttemptAt)
  const day =
    moment.toDateString() === new Date().toDateString() ? 'today' : 'tomorrow'
  const time = moment.toLocaleTimeString(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
  })

  return `${day} at ${time}`
}
