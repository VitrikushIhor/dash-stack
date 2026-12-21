/** Copy of the sign-in page and sign-out (design README "Sign-in"). */
export const SIGN_IN_COPY = {
  title: 'Sign in',
  description: 'For platform staff. Use your Dash Stack account.',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  submit: 'Sign in',
  submitting: 'Signing in…',
  forgotPassword: 'Forgot password?',
  invalidEmail: 'Enter a valid email address.',
  missingPassword: 'Enter your password.',
  signOut: 'Sign out',
  signOutFailed: 'Couldn’t sign out. Try again.',
  tryAgain: 'Try again',
} as const

/** Main app page that "Forgot password?" opens (`frontend` `ROUTES.forgotPassword`). */
export const FORGOT_PASSWORD_PATH = '/forgot-password'

export type SignInErrorCopy = { title: string; detail?: string }

export const SIGN_IN_ERROR_COPY = {
  wrongCredentials: { title: 'Wrong email or password.' },
  emailNotVerified: {
    title: 'Verify your email first',
    detail: 'Open the link we sent you, then sign in again.',
  },
  tooManyAttempts: { title: 'Too many attempts', detail: 'Wait a minute and try again.' },
  unreachable: {
    title: 'Couldn’t reach the server',
    detail: 'Check your connection and try again.',
  },
} as const satisfies Record<string, SignInErrorCopy>

/** The parts of a failed `POST /api/auth/login` the copy depends on. */
export type SignInFailure = { status: number | undefined }

const HTTP_BAD_REQUEST = 400
const HTTP_UNAUTHORIZED = 401
const HTTP_FORBIDDEN = 403
const HTTP_TOO_MANY_REQUESTS = 429

/**
 * README copy for a failed sign-in. `400` is the login DTO rejecting the password shape (for
 * example shorter than 8 characters), which can never be a correct password, so it reads as wrong
 * credentials. Network failures, timeouts, a role that could not be loaded and server errors read
 * as "Couldn’t reach the server".
 */
export function signInErrorCopy({ status }: SignInFailure): SignInErrorCopy {
  switch (status) {
    case HTTP_BAD_REQUEST:
    case HTTP_UNAUTHORIZED:
      return SIGN_IN_ERROR_COPY.wrongCredentials
    case HTTP_FORBIDDEN:
      return SIGN_IN_ERROR_COPY.emailNotVerified
    case HTTP_TOO_MANY_REQUESTS:
      return SIGN_IN_ERROR_COPY.tooManyAttempts
    default:
      return SIGN_IN_ERROR_COPY.unreachable
  }
}
