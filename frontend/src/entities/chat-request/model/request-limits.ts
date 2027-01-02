/** The limits of requests in social-chat. Lengths are in Unicode code points. */
export const REQUEST_LIMITS = {
  minIntro: 10,
  maxIntro: 300,
  perDay: 10,
  openDays: 14,
  waitDays: 30,
} as const
