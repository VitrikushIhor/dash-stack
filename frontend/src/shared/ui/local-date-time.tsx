'use client'

import { useSyncExternalStore } from 'react'

const LOCALE = 'en-GB'
const SERVER_TIME_ZONE = 'UTC'

const subscribe = () => () => undefined
const getBrowserTimeZone = () => undefined
const getServerTimeZone = () => SERVER_TIME_ZONE

/**
 * A moment in the time zone of the browser, such as "14 January, 12:00". The server does not know
 * that zone, so the first render is in UTC and the browser corrects it after hydration.
 */
export function LocalDateTime({ value }: { value: string }) {
  const timeZone = useSyncExternalStore(
    subscribe,
    getBrowserTimeZone,
    getServerTimeZone
  )
  const moment = new Date(value)
  const date = moment.toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'long',
    timeZone,
  })
  const time = moment.toLocaleTimeString(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  })

  return (
    <time dateTime={value}>
      {date}, {time}
    </time>
  )
}
