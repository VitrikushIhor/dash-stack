import { ROUTES } from './constants/routes'
import { env } from './env'

const PROTECTED_PATHS = [
  ROUTES.settings,
  ROUTES.vocabSettings,
  ROUTES.organizations,
  ROUTES.acceptInvite,
  ROUTES.createOrganization,
  ROUTES.vocabDeckNew,
  ROUTES.learningTestNew,
  ROUTES.learningResults,
]

const SOCIAL_CHAT_PATHS = [ROUTES.partners, ROUTES.chat]

const AUTH_PATHS = [
  ROUTES.signIn,
  ROUTES.signUp,
  ROUTES.forgotPassword,
  ROUTES.resetPassword,
]

const CREDENTIAL_PATHS = new Set<string>([
  ROUTES.acceptInvite,
  ROUTES.signIn,
  ROUTES.resetPassword,
  ROUTES.verifyEmail,
])

export function isCredentialPath(pathname: string): boolean {
  return CREDENTIAL_PATHS.has(pathname)
}

function isUnder(pathname: string, paths: readonly string[]): boolean {
  return paths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  )
}

// While chat is off its pages do not exist, so they answer 404 and not a sign-in redirect.
function isSocialChatPath(pathname: string): boolean {
  return (
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED && isUnder(pathname, SOCIAL_CHAT_PATHS)
  )
}

export function isProtectedPath(pathname: string): boolean {
  return (
    isUnder(pathname, PROTECTED_PATHS) ||
    isSocialChatPath(pathname) ||
    /^\/(?:vocab\/decks|learning\/tests)\/[^/]+\/edit(?:\/|$)/.test(pathname)
  )
}

export function isAuthPath(pathname: string): boolean {
  return isUnder(pathname, AUTH_PATHS)
}

export const SESSION_UNAVAILABLE_PATH = '/session-unavailable'
