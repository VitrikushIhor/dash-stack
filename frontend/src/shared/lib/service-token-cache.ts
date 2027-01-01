export const SERVICE_TOKEN_STATUS = {
  ISSUED: 'issued',
  UNAUTHENTICATED: 'unauthenticated',
  UNAVAILABLE: 'unavailable',
} as const

export type ServiceTokenOutcome =
  | {
      status: typeof SERVICE_TOKEN_STATUS.ISSUED
      token: string
      expiresAt: number
    }
  | { status: typeof SERVICE_TOKEN_STATUS.UNAUTHENTICATED }
  | { status: typeof SERVICE_TOKEN_STATUS.UNAVAILABLE }

type CacheEntry = {
  outcome: Promise<ServiceTokenOutcome>
  requestedAt: number
  usableUntil: number
}

type TokenCache = Map<string, CacheEntry>

const EXPIRY_MARGIN_MS = 30_000
const MIN_AGE_TO_REPLACE_MS = 30_000
const CACHE_KEY = Symbol.for('dash-stack.service-token-cache')

// A server action and a route handler can load separate copies of this module, and
// sign-out in an action must remove the token that a route handler uses.
const globalScope = globalThis as typeof globalThis & {
  [CACHE_KEY]?: TokenCache
}

function getCache(): TokenCache {
  globalScope[CACHE_KEY] ??= new Map()
  return globalScope[CACHE_KEY]
}

function removeExpired(cache: TokenCache, now: number): void {
  for (const [accessToken, entry] of cache) {
    if (entry.usableUntil <= now) cache.delete(accessToken)
  }
}

/**
 * Returns the service token of the person who owns this access token. The key is the
 * whole signed access token, so one person can never get the token of another.
 * Parallel calls share one request; failures are not kept.
 */
export function getServiceToken(
  accessToken: string,
  issue: () => Promise<ServiceTokenOutcome>
): Promise<ServiceTokenOutcome> {
  const cache = getCache()
  const now = Date.now()
  removeExpired(cache, now)

  const known = cache.get(accessToken)
  if (known) return known.outcome

  const entry: CacheEntry = {
    outcome: issue(),
    requestedAt: now,
    usableUntil: Infinity,
  }
  cache.set(accessToken, entry)
  void entry.outcome.then((outcome) => {
    if (outcome.status === SERVICE_TOKEN_STATUS.ISSUED) {
      entry.usableUntil = outcome.expiresAt - EXPIRY_MARGIN_MS
    } else if (cache.get(accessToken) === entry) {
      cache.delete(accessToken)
    }
  })
  return entry.outcome
}

/**
 * Lets the next call ask for a new token after social-chat rejected this one. A fresh token
 * stays: another one would be rejected too, and core-api issues only 30 a minute per person.
 */
export function replaceRejectedServiceToken(accessToken: string): void {
  const entry = getCache().get(accessToken)
  if (entry && Date.now() - entry.requestedAt >= MIN_AGE_TO_REPLACE_MS) {
    forgetServiceToken(accessToken)
  }
}

export function forgetServiceToken(accessToken: string | undefined): void {
  if (accessToken) getCache().delete(accessToken)
}
