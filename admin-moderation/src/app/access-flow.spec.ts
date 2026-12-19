import { provideHttpClient, withInterceptors, type HttpRequest } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { DestroyRef, inject, provideEnvironmentInitializer } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router, type Route, type Routes } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { screen, within } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { loadAccessOnStartup, provideConsoleRouter } from './app.config'
import { routes } from './app.routes'
import { ApiError, GraphqlClient, authInterceptor } from './shared/api'
import { TypedDocumentString } from './shared/generated'
import { ACCOUNT_URL, AccessStore, MAIN_APP_URL, provideAccessPort } from './shell/data'
import type { PlatformRole } from './shell/model'

type ResolveCaseData = { resolveLearningModerationCase: { caseId: string } }
type ResolveCaseVariables = Record<string, never>
type Lifecycle = { created: boolean; destroyed: boolean }
type RoleCase = { role: PlatformRole; url: string; badge: string; heading: string }

const MAIN_APP = 'http://main.test'
const ROLE_OPERATION = 'MyLearningPlatformRole'
const BANNER_TITLE = 'Your moderation access changed. Some sections are no longer available.'
const ACCOUNT = { email: 'olena@example.com', firstName: 'Olena', lastName: 'Koval' }

const ResolveCaseDocument = new TypedDocumentString<ResolveCaseData, ResolveCaseVariables>(
  'mutation ResolveCase { resolveLearningModerationCase { caseId } }'
)

/** `/audit` reads its first page on open. */
const AUDIT_OPERATION = 'LearningPlatformAuditEventsForAdministration'
const EMPTY_AUDIT_PAGE = { hasNextPage: false, endCursor: null, events: [] }

const ROLE_CASES: readonly RoleCase[] = [
  { role: 'MODERATOR', url: '/', badge: 'Moderator', heading: 'Find content' },
  {
    role: 'SENIOR_MODERATOR',
    url: '/cases/resolve',
    badge: 'Senior moderator',
    heading: 'Resolve case',
  },
  { role: 'PLATFORM_ADMIN', url: '/audit', badge: 'Platform administrator', heading: 'Audit log' },
]

function isOperation(request: HttpRequest<unknown>, operation: string): boolean {
  return request.url === '/graphql' && JSON.stringify(request.body).includes(operation)
}

function graphqlError(code: string): object {
  return { data: null, errors: [{ message: 'Rejected', extensions: { code } }] }
}

/** Adds a route-level provider to `/cases/resolve` that records when its injector dies. */
function withResolveCaseProbe(source: Routes, lifecycle: Lifecycle): Routes {
  const addProbe = (route: Route): Route => {
    if (route.path === 'cases/resolve') {
      return {
        ...route,
        providers: [
          provideEnvironmentInitializer(() => {
            lifecycle.created = true
            inject(DestroyRef).onDestroy(() => (lifecycle.destroyed = true))
          }),
        ],
      }
    }
    return route.children ? { ...route, children: route.children.map(addProbe) } : route
  }
  return source.map(addProbe)
}

describe('Access on startup and mid-session', () => {
  let http: HttpTestingController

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
  })

  afterEach(() => http.verify())

  async function startWithRole(role: PlatformRole | null): Promise<void> {
    const loading = TestBed.runInInjectionContext(loadAccessOnStartup)
    http
      .expectOne((request) => isOperation(request, ROLE_OPERATION))
      .flush({ data: { myLearningPlatformRole: role } })
    await loading
    if (role !== null) http.expectOne(ACCOUNT_URL).flush(ACCOUNT)
  }

  async function open(url: string): Promise<RouterTestingHarness> {
    const harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(url)
    return harness
  }

  function sendResolveCase(): { error: ApiError | undefined } {
    const outcome: { error: ApiError | undefined } = { error: undefined }
    TestBed.inject(GraphqlClient)
      .request(ResolveCaseDocument, {})
      .subscribe({ error: (error: ApiError) => (outcome.error = error) })
    return outcome
  }

  describe('startup', () => {
    it.each(ROLE_CASES)(
      'should open $url for a $role with the account and role in the footer',
      async ({ role, url, badge, heading }) => {
        await startWithRole(role)
        await open(url)
        for (const page of http.match((request) => isOperation(request, AUDIT_OPERATION))) {
          page.flush({ data: { learningPlatformAuditEvents: EMPTY_AUDIT_PAGE } })
        }

        expect(TestBed.inject(Router).url).toBe(url)
        expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
        const account = screen.getByRole('button', { name: 'Account menu' })
        expect(account).toHaveTextContent('Olena Koval')
        expect(account).toHaveTextContent(badge)
        expect(account).toHaveTextContent('OK')
      }
    )

    it('should send an account without a role to Access denied with a way back', async () => {
      await startWithRole(null)
      await open('/cases/resolve')

      expect(TestBed.inject(Router).url).toBe('/denied')
      const panel = screen.getByRole('status')
      expect(within(panel).getByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
      expect(panel).toHaveTextContent(
        'Your account doesn’t have a moderation role. Ask a platform administrator.'
      )
      expect(within(panel).getByRole('link', { name: 'Back to Dash Stack' })).toHaveAttribute(
        'href',
        MAIN_APP
      )
    })

    it('should send a visitor without a session to sign-in with the requested path', async () => {
      const loading = TestBed.runInInjectionContext(loadAccessOnStartup)
      http
        .expectOne((request) => isOperation(request, ROLE_OPERATION))
        .flush(graphqlError('UNAUTHORIZED'))
      http
        .expectOne('/api/auth/refresh')
        .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' })
      await loading

      await open('/tests/test-1?from=link')

      expect(TestBed.inject(Router).url).toBe('/sign-in?returnUrl=%2Ftests%2Ftest-1%3Ffrom%3Dlink')
      expect(TestBed.inject(AccessStore).status()).toBe('unknown')
      http.expectNone(ACCOUNT_URL)
    })

    it('should replay the role query after a successful refresh', async () => {
      const loading = TestBed.runInInjectionContext(loadAccessOnStartup)
      http
        .expectOne((request) => isOperation(request, ROLE_OPERATION))
        .flush(graphqlError('UNAUTHORIZED'))
      http.expectOne('/api/auth/refresh').flush({})
      http
        .expectOne((request) => isOperation(request, ROLE_OPERATION))
        .flush({ data: { myLearningPlatformRole: 'MODERATOR' } })
      await loading
      http.expectOne(ACCOUNT_URL).flush(ACCOUNT)

      expect(TestBed.inject(AccessStore).role()).toBe('MODERATOR')
    })
  })

  describe('access lost mid-session', () => {
    it('should re-read the role, close the privileged page and show the banner', async () => {
      const lifecycle: Lifecycle = { created: false, destroyed: false }
      await startWithRole('SENIOR_MODERATOR')
      const router = TestBed.inject(Router)
      router.resetConfig(withResolveCaseProbe(routes, lifecycle))
      const harness = await open('/cases/resolve')
      expect(lifecycle.created).toBe(true)

      const outcome = sendResolveCase()
      http
        .expectOne((request) => isOperation(request, 'ResolveCase'))
        .flush(graphqlError('SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION'))
      http
        .expectOne((request) => isOperation(request, ROLE_OPERATION))
        .flush({ data: { myLearningPlatformRole: 'MODERATOR' } })
      await vi.waitFor(() => expect(router.url).toBe('/'))
      await harness.fixture.whenStable()

      expect(outcome.error?.code).toBe('SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION')
      expect(lifecycle.destroyed).toBe(true)
      const banner = await screen.findByRole('alert')
      expect(within(banner).getByRole('heading', { name: BANNER_TITLE })).toBeInTheDocument()
      expect(banner).toHaveTextContent('The page you were on was closed. You are still signed in.')
      const nav = within(screen.getByRole('navigation', { name: 'Main' }))
      expect(nav.queryByRole('link', { name: 'Resolve case' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Account menu' })).toHaveTextContent('Moderator')
      http.expectNone('/api/auth/refresh')
      expect(TestBed.inject(AccessStore).status()).toBe('ready')
    })

    it('should send a fully revoked account to Access denied', async () => {
      await startWithRole('SENIOR_MODERATOR')
      const router = TestBed.inject(Router)
      await open('/cases/resolve')

      sendResolveCase()
      http
        .expectOne((request) => isOperation(request, 'ResolveCase'))
        .flush(graphqlError('MODERATION_ROLE_REQUIRED'))
      http
        .expectOne((request) => isOperation(request, ROLE_OPERATION))
        .flush({ data: { myLearningPlatformRole: null } })

      await vi.waitFor(() => expect(router.url).toBe('/denied'))
    })

    it('should hide the banner from Go to Find content', async () => {
      await startWithRole('PLATFORM_ADMIN')
      const router = TestBed.inject(Router)
      const harness = await open('/roles')
      http
        .expectOne((request) =>
          isOperation(request, 'LearningPlatformRoleAssignmentsForAdministration')
        )
        .flush({
          data: {
            learningPlatformRoleAssignments: {
              hasNextPage: false,
              endCursor: null,
              assignments: [],
            },
          },
        })

      sendResolveCase()
      http
        .expectOne((request) => isOperation(request, 'ResolveCase'))
        .flush(graphqlError('PLATFORM_ADMIN_REQUIRED'))
      http
        .expectOne((request) => isOperation(request, ROLE_OPERATION))
        .flush({ data: { myLearningPlatformRole: 'SENIOR_MODERATOR' } })
      await vi.waitFor(() => expect(router.url).toBe('/'))
      await harness.fixture.whenStable()

      await userEvent.click(await screen.findByRole('button', { name: 'Go to Find content' }))
      await harness.fixture.whenStable()

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('should hide the banner when the user opens another page', async () => {
      await startWithRole('PLATFORM_ADMIN')
      const router = TestBed.inject(Router)
      const harness = await open('/deletion')

      sendResolveCase()
      http
        .expectOne((request) => isOperation(request, 'ResolveCase'))
        .flush(graphqlError('PLATFORM_ADMIN_REQUIRED'))
      http
        .expectOne((request) => isOperation(request, ROLE_OPERATION))
        .flush({ data: { myLearningPlatformRole: 'SENIOR_MODERATOR' } })
      await vi.waitFor(() => expect(router.url).toBe('/'))
      await harness.fixture.whenStable()
      expect(await screen.findByRole('alert')).toBeInTheDocument()

      await harness.navigateByUrl('/cases/resolve')

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })

  describe('self-moderation', () => {
    it('should keep the page, the role and no banner on a self-moderation code', async () => {
      await startWithRole('SENIOR_MODERATOR')
      const harness = await open('/cases/resolve')

      const outcome = sendResolveCase()
      http
        .expectOne((request) => isOperation(request, 'ResolveCase'))
        .flush(graphqlError('SELF_OPENED_CASE_RESOLUTION'))
      await harness.fixture.whenStable()

      expect(outcome.error?.code).toBe('SELF_OPENED_CASE_RESOLUTION')
      http.expectNone((request) => isOperation(request, ROLE_OPERATION))
      expect(TestBed.inject(Router).url).toBe('/cases/resolve')
      expect(TestBed.inject(AccessStore).accessChanged()).toBe(false)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })
})
