import { countDaysBetween, getLocalDay } from '@/shared/lib'

const LOCALE = 'en-GB'
const DAYS_WITH_WEEKDAY = 6

type DayStyle = { weekday: 'long' | 'short'; month: 'long' | 'short' }

const DAY_ABOVE_MESSAGES: DayStyle = { weekday: 'long', month: 'long' }
const DAY_IN_LIST: DayStyle = { weekday: 'short', month: 'short' }

/** All times are in the time zone of this device, such as "14:02". */
export const formatTime = (value: string): string =>
  new Date(value).toLocaleTimeString(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
  })

function formatDay(
  value: string,
  today: string,
  { weekday, month }: DayStyle
): string {
  const moment = new Date(value)
  const day = getLocalDay(moment)
  const daysAgo = countDaysBetween(day, today)

  // The clock of this device can be behind the service.
  if (daysAgo <= 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  if (daysAgo <= DAYS_WITH_WEEKDAY) {
    return moment.toLocaleDateString(LOCALE, { weekday })
  }

  const isThisYear = day.slice(0, 4) === today.slice(0, 4)

  return moment.toLocaleDateString(LOCALE, {
    day: 'numeric',
    month,
    year: isThisYear ? undefined : 'numeric',
  })
}

/** "Today", "Yesterday", "Monday", "14 January" or "14 January 2026". */
export const formatDayAboveMessages = (value: string, today: string): string =>
  formatDay(value, today, DAY_ABOVE_MESSAGES)

/** "14:02" for today, then "Yesterday", "Mon", "14 Jan" or "14 Jan 2026". */
export function formatTimeInList(value: string, today: string): string {
  const isToday = countDaysBetween(getLocalDay(new Date(value)), today) <= 0

  return isToday ? formatTime(value) : formatDay(value, today, DAY_IN_LIST)
}
