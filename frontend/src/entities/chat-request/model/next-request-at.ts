import { REQUEST_LIMITS } from './request-limits'

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** When I can ask the same person again. The wait counts from sending, not from cancelling. */
export function getNextRequestAt(sentAt: string): string {
  return new Date(
    new Date(sentAt).getTime() + REQUEST_LIMITS.waitDays * MS_PER_DAY
  ).toISOString()
}
