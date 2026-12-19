import { SIGN_IN_PATH } from '../../shared/api'
import { HOME_PATH } from './shell-paths.model'

const BACKSLASH = '\\'
const LAST_CONTROL_CHAR_CODE = 0x20
const DELETE_CHAR_CODE = 0x7f

/** Browsers drop tabs and line breaks from URLs, so `/\t/host` would become `//host`. */
function hasControlOrSpace(value: string): boolean {
  return Array.from(value).some((char) => {
    const code = char.codePointAt(0) ?? 0
    return code <= LAST_CONTROL_CHAR_CODE || code === DELETE_CHAR_CODE
  })
}

function pathOf(url: string): string {
  return (url.split(/[?#]/)[0] ?? url).toLowerCase()
}

function isSignInPath(url: string): boolean {
  const path = pathOf(url)
  return path === SIGN_IN_PATH || path === `${SIGN_IN_PATH}/`
}

/**
 * Return URL after signing in (ARCHITECTURE.md §9.1). Only an internal path is accepted: it starts
 * with a single `/`, not `//` or `/\`, and is not `/sign-in`. Anything else becomes `/`, which
 * blocks open redirects.
 */
export function safeReturnUrl(value: string | null | undefined): string {
  if (!value?.startsWith('/')) return HOME_PATH
  const second = value.charAt(1)
  if (second === '/' || second === BACKSLASH) return HOME_PATH
  if (hasControlOrSpace(value) || isSignInPath(value)) return HOME_PATH
  return value
}
