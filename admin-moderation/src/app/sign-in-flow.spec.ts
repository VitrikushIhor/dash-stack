import { provideHttpClient, withInterceptors, type HttpRequest } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { screen, within } from '@testing-library/angular'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { provideConsoleRouter } from './app.config'
import { REQUEST_TIMEOUT_MS, authInterceptor } from './shared/api'
import {
  ACCOUNT_URL,
  AccessStore,
  LOGIN_URL,
  LOGOUT_URL,
  MAIN_APP_URL,
  provideAccessPort,
} from './shell/data'
import type { PlatformRole } from './shell/model'

type ErrorCase = {
  name: string
  fail: (http: HttpTestingController) => void
  title: string
  detail?: string
}

const MAIN_APP = 'http://main.test'
const EMAIL = 'olena@example.com'
const PASSWORD = '  correct horse  '
const ACCOUNT = { email: EMAIL, firstName: 'Olena', lastName: 'Koval' }
const SIGN_OUT_FAILED = 'Couldn’t sign out. Try again.'
/** `/audit` reads its first page on open. */
const AUDIT_OPERATION = 'LearningPlatformAuditEventsForAdministration'
const EMPTY_AUDIT_PAGE = { hasNextPage: false, endCursor: null, events: [] }

function isRoleQuery(request: HttpRequest<unknown>): boolean {
  return (
    request.url === '/graphql' && JSON.stringify(request.body).includes('MyLearningPlatformRole')
  )
}

function failLogin(status: number, statusText: string): (http: HttpTestingController) => void {
  return (http) =>
    http
      .expectOne(LOGIN_URL)
      .flush({ statusCode: status, message: statusText }, { status, statusText })
}

const ERROR_CASES: readonly ErrorCase[] = [
  {
    name: '401 wrong credentials',
    fail: failLogin(401, 'Unauthorized'),
    title: 'Wrong email or password.',
  },
  {
    name: '403 email not verified',
    fail: failLogin(403, 'Forbidden'),
    title: 'Verify your email first',
    detail: 'Open the link we sent you, then sign in again.',
  },
  {
    name: '429 too many attempts',
    fail: failLogin(429, 'Too Many Requests'),
    title: 'Too many attempts',
    detail: 'Wait a minute and try again.',
  },
  {
    name: 'a network failure',
    fail: (http) => http.expectOne(LOGIN_URL).error(new ProgressEvent('error')),
    title: 'Couldn’t reach the server',
    detail: 'Check your connection and try again.',
  },
]

describe('Sign-in and sign-out', () => {
  let http: HttpTestingController
  let user: UserEvent

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideConsoleRouter(),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideAccessPort(),
        { provide: MAIN_APP_URL, useValue: MAIN_APP },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    user = userEvent.setup()
  })

  afterEach(() => http.verify())

  async function open(url: string): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(url)
    return harness
  }

  function emailField(): HTMLInputElement {
    return screen.getByLabelText<HTMLInputElement>('Email')
  }

  function passwordField(): HTMLInputElement {
    return screen.getByLabelText<HTMLInputElement>('Password')
  }

  async function submitCredentials(email = EMAIL, password = PASSWORD): Promise<void> {
    await user.type(emailField(), email)
    await user.type(passwordField(), password)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
  }

  async function answerRole(role: PlatformRole | null): Promise<void> {
    http.expectOne(isRoleQuery).flush({ data: { myLearningPlatformRole: role } })
    if (role !== null) {
      await vi.waitFor(() => http.expectOne(ACCOUNT_URL).flush(ACCOUNT))
    }
  }

  describe('page', () => {
    it('should show the brand, the card and start with focus in Email', async () => {
      const harness = await open('/sign-in')
      await harness.fixture.whenStable()

      expect(screen.getByText('Learning moderation')).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
      expect(
        screen.getByText('For platform staff. Use your Dash Stack account.')
      ).toBeInTheDocument()
      expect(emailField()).toHaveFocus()
      expect(emailField()).toHaveAttribute('autocomplete', 'username')
      expect(passwordField()).toHaveAttribute('autocomplete', 'current-password')
      expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
        'href',
        `${MAIN_APP}/forgot-password`
      )
      expect(screen.getByRole('button', { name: 'Theme and palette' })).toBeInTheDocument()
    })

    it('should send a signed-in user to the console', async () => {
      TestBed.inject(AccessStore).setRole('MODERATOR')

      await open('/sign-in?returnUrl=%2Faudit')

      expect(TestBed.inject(Router).url).toBe('/')
    })
  })

  describe('validation', () => {
    it('should show both messages under the fields and send nothing', async () => {
      await open('/sign-in')

      await user.click(screen.getByRole('button', { name: 'Sign in' }))

      expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
      expect(screen.getByText('Enter your password.')).toBeInTheDocument()
      expect(emailField()).toHaveFocus()
      http.expectNone(LOGIN_URL)
    })

    it('should reject an email without a domain', async () => {
      await open('/sign-in')

      await submitCredentials('olena', PASSWORD)

      expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
      expect(screen.queryByText('Enter your password.')).not.toBeInTheDocument()
      http.expectNone(LOGIN_URL)
    })
  })

  describe('success', () => {
    it('should send the untrimmed password and open the return URL for a staff role', async () => {
      await open('/sign-in?returnUrl=%2Fcases%2Fresolve%3FcaseId%3Dcase-1')

      await submitCredentials()
      const login = http.expectOne(LOGIN_URL)
      expect(login.request.method).toBe('POST')
      expect(login.request.body).toEqual({ email: EMAIL, password: PASSWORD })
      login.flush({ authenticated: true })
      await answerRole('SENIOR_MODERATOR')

      await vi.waitFor(() =>
        expect(TestBed.inject(Router).url).toBe('/cases/resolve?caseId=case-1')
      )
      expect(TestBed.inject(AccessStore).role()).toBe('SENIOR_MODERATOR')
    })

    it('should open Find content without a return URL', async () => {
      await open('/sign-in')

      await submitCredentials()
      http.expectOne(LOGIN_URL).flush({ authenticated: true })
      await answerRole('MODERATOR')

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'))
    })

    it('should send an account without a role to Access denied', async () => {
      await open('/sign-in?returnUrl=%2Faudit')

      await submitCredentials()
      http.expectOne(LOGIN_URL).flush({ authenticated: true })
      await answerRole(null)

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/denied'))
    })

    it.each(['//evil.example', 'https://evil.example', '/sign-in'])(
      'should fall back to / for the unsafe return URL %s',
      async (returnUrl) => {
        await open(`/sign-in?returnUrl=${encodeURIComponent(returnUrl)}`)

        await submitCredentials()
        http.expectOne(LOGIN_URL).flush({ authenticated: true })
        await answerRole('PLATFORM_ADMIN')

        await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'))
      }
    )
  })

  describe('submitting', () => {
    it('should lock the form, show Signing in… and ignore a second submit', async () => {
      await open('/sign-in')

      await submitCredentials()
      const button = await screen.findByRole('button', { name: 'Signing in…' })

      expect(button).toHaveAttribute('aria-busy', 'true')
      expect(button).toHaveAttribute('aria-disabled', 'true')
      expect(emailField()).toBeDisabled()
      expect(passwordField()).toBeDisabled()
      await user.click(button)
      http.expectOne(LOGIN_URL).flush({ authenticated: true })
      await answerRole('MODERATOR')
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'))
    })
  })

  describe('errors', () => {
    it.each(ERROR_CASES)(
      'should show the copy for $name, keep the email and clear the password',
      async ({ fail, title, detail }) => {
        await open('/sign-in')

        await submitCredentials()
        fail(http)

        const alert = await screen.findByRole('alert')
        expect(within(alert).getByRole('heading', { name: title })).toBeInTheDocument()
        if (detail) expect(alert).toHaveTextContent(detail)
        expect(emailField()).toHaveValue(EMAIL)
        expect(passwordField()).toHaveValue('')
        expect(passwordField()).toBeEnabled()
        await vi.waitFor(() => expect(passwordField()).toHaveFocus())
        expect(screen.queryByText('Enter your password.')).not.toBeInTheDocument()
        expect(TestBed.inject(Router).url).toBe('/sign-in')
      }
    )

    it('should show the network copy when the request times out', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      try {
        await open('/sign-in')
        await submitCredentials()
        const login = http.expectOne(LOGIN_URL)

        await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)

        expect(login.cancelled).toBe(true)
        const alert = await screen.findByRole('alert')
        expect(
          within(alert).getByRole('heading', { name: 'Couldn’t reach the server' })
        ).toBeInTheDocument()
        expect(passwordField()).toHaveValue('')
      } finally {
        vi.useRealTimers()
      }
    })

    it('should show the network copy when the role cannot be loaded after signing in', async () => {
      await open('/sign-in')

      await submitCredentials()
      http.expectOne(LOGIN_URL).flush({ authenticated: true })
      http.expectOne(isRoleQuery).error(new ProgressEvent('error'))

      const alert = await screen.findByRole('alert')
      expect(
        within(alert).getByRole('heading', { name: 'Couldn’t reach the server' })
      ).toBeInTheDocument()
      expect(TestBed.inject(Router).url).toBe('/sign-in')
    })
  })

  describe('sign-out', () => {
    async function signOutFromSidebar(): Promise<void> {
      await user.click(screen.getByRole('button', { name: 'Account menu' }))
      await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
    }

    it('should log out, clear the access and open sign-in', async () => {
      const access = TestBed.inject(AccessStore)
      access.setRole('PLATFORM_ADMIN')
      access.setAccount({ displayName: 'Olena Koval' })
      await open('/audit')
      http
        .expectOne((request) => JSON.stringify(request.body).includes(AUDIT_OPERATION))
        .flush({ data: { learningPlatformAuditEvents: EMPTY_AUDIT_PAGE } })

      await signOutFromSidebar()
      const logout = http.expectOne(LOGOUT_URL)
      expect(logout.request.method).toBe('POST')
      logout.flush({ success: true })

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/sign-in'))
      expect(access.status()).toBe('unknown')
      expect(access.role()).toBeNull()
      expect(access.account()).toBeNull()
      expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    })

    it('should keep the session and say so when the call fails', async () => {
      const access = TestBed.inject(AccessStore)
      access.setRole('MODERATOR')
      await open('/')

      await signOutFromSidebar()
      http
        .expectOne(LOGOUT_URL)
        .flush(
          { statusCode: 500, message: 'Internal' },
          { status: 500, statusText: 'Server Error' }
        )

      expect(await screen.findByText(SIGN_OUT_FAILED)).toBeInTheDocument()
      expect(TestBed.inject(Router).url).toBe('/')
      expect(access.role()).toBe('MODERATOR')
    })

    it('should let an account without a role sign out from Access denied', async () => {
      TestBed.inject(AccessStore).setRole(null)
      await open('/denied')

      await user.click(screen.getByRole('button', { name: 'Sign out' }))
      http.expectOne(LOGOUT_URL).flush({ success: true })

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/sign-in'))
      expect(TestBed.inject(AccessStore).status()).toBe('unknown')
    })

    it('should keep Access denied open when sign-out fails there', async () => {
      TestBed.inject(AccessStore).setRole(null)
      await open('/denied')

      await user.click(screen.getByRole('button', { name: 'Sign out' }))
      http.expectOne(LOGOUT_URL).error(new ProgressEvent('error'))

      expect(await screen.findByText(SIGN_OUT_FAILED)).toBeInTheDocument()
      expect(TestBed.inject(Router).url).toBe('/denied')
      expect(TestBed.inject(AccessStore).status()).toBe('denied')
    })
  })
})
