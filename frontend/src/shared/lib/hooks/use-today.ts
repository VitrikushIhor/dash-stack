'use client'

import { useSyncExternalStore } from 'react'
import { getLocalDay } from '../local-day'

const CHECK_INTERVAL_MS = 60_000

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, CHECK_INTERVAL_MS)

  return () => clearInterval(timer)
}

const getSnapshot = () => getLocalDay(new Date())
// The server does not know the time zone of the person.
const getServerSnapshot = () => null

/** Today on this device, such as "2027-01-14". It changes at midnight, and is null on the server. */
export function useToday(): string | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
