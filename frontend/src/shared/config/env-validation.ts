const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
])
// A name without dots, such as a Compose service. Normally only a private network resolves it.
const SERVICE_NAME_PATTERN = /^[a-z][a-z0-9-]*$/
const AUTH0_DOMAIN_PATTERN =
  /^(?!.*(?:change.?me|placeholder|your-))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i
const PLACEHOLDER_PATTERN = /(?:change.?me|placeholder|your-)/i

function isSecureOrLoopback(url: URL): boolean {
  if (url.username || url.password) return false

  return (
    url.protocol === 'https:' ||
    (LOOPBACK_HOSTNAMES.has(url.hostname) && url.protocol === 'http:')
  )
}

export function isValidProductionOrigin(value: string): boolean {
  try {
    const url = new URL(value)

    return url.origin === value && isSecureOrLoopback(url)
  } catch {
    return false
  }
}

/** An address that only the Next.js server calls. Inside a private network it can be `http`. */
export function isValidProductionServiceOrigin(value: string): boolean {
  if (isValidProductionOrigin(value)) return true

  try {
    const url = new URL(value)

    return (
      url.origin === value &&
      url.protocol === 'http:' &&
      SERVICE_NAME_PATTERN.test(url.hostname)
    )
  } catch {
    return false
  }
}

export function isValidProductionUrl(value: string): boolean {
  try {
    const url = new URL(value)

    return !url.search && !url.hash && isSecureOrLoopback(url)
  } catch {
    return false
  }
}

export function isValidOAuthConfiguration(
  domain: string | undefined,
  clientId: string | undefined,
  appUrl: string | undefined
): boolean {
  if (!domain || !clientId || !appUrl) return false

  return (
    AUTH0_DOMAIN_PATTERN.test(domain) &&
    !domain.includes('..') &&
    !PLACEHOLDER_PATTERN.test(clientId) &&
    isValidProductionOrigin(appUrl)
  )
}
