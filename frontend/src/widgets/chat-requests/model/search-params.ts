import { parseAsStringEnum } from 'nuqs/server'

export const REQUESTS_TAB = {
  RECEIVED: 'received',
  SENT: 'sent',
} as const

export type RequestsTab = (typeof REQUESTS_TAB)[keyof typeof REQUESTS_TAB]

export const requestsSearchParams = {
  tab: parseAsStringEnum(Object.values(REQUESTS_TAB)).withDefault(
    REQUESTS_TAB.RECEIVED
  ),
}
