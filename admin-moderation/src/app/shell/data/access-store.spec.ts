import { provideHttpClient, withInterceptors } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { ACCESS_PORT, SESSION_STORAGE_KEYS, authInterceptor } from '../../shared/api'
import { ACCOUNT_URL } from './access-api'
import { AccessStore } from './access-store'
import { provideAccessPort } from './provide-access-port'
import { THEME_STORAGE_KEY } from './theme-store'

type Setup = { store: InstanceType<typeof AccessStore>; http: HttpTestingController }

const GRAPHQL_URL = '/graphql'

function setup(): Setup {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideAccessPort(),
    ],
  })
  return { store: TestBed.inject(AccessStore), http: TestBed.inject(HttpTestingController) }
}

describe('AccessStore', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify()
    localStorage.clear()
  })

  describe('capabilities', () => {
    it('should grant nothing before the role is known', () => {
      const { store } = setup()

      expect(store.status()).toBe('unknown')
      expect(store.canReview()).toBe(false)
    })

    it('should give a moderator review only', () => {
      const { store } = setup()
      store.setRole('MODERATOR')

      expect(store.canReview()).toBe(true)
      expect(store.canPreviewLineage()).toBe(false)
      expect(store.canResolve()).toBe(false)
      expect(store.canPurge()).toBe(false)
    })

    it('should give a senior moderator lineage and cases but no administration', () => {
      const { store } = setup()
      store.setRole('SENIOR_MODERATOR')

      expect(store.canPreviewLineage()).toBe(true)
      expect(store.canBlock()).toBe(true)
      expect(store.canResolve()).toBe(true)
      expect(store.canPurge()).toBe(false)
      expect(store.canManageRoles()).toBe(false)
      expect(store.canReadAudit()).toBe(false)
    })

    it('should give a platform administrator every capability', () => {
      const { store } = setup()
      store.setRole('PLATFORM_ADMIN')

      expect(store.canPurge()).toBe(true)
      expect(store.canManageRoles()).toBe(true)
      expect(store.canReadAudit()).toBe(true)
      expect(store.roleLabel()).toBe('Platform administrator')
    })

    it('should mark a missing role as denied', () => {
      const { store } = setup()
      store.setRole(null)

      expect(store.status()).toBe('denied')
    })
  })

  describe('account', () => {
    it('should derive the initials of the signed-in account', () => {
      const { store } = setup()
      store.setAccount({ displayName: 'Olena Koval' })

      expect(store.accountInitials()).toBe('OK')
    })
  })

  describe('load', () => {
    it('should store the role and then load the footer account', async () => {
      const { store, http } = setup()

      const loading = store.load()
      http.expectOne(GRAPHQL_URL).flush({ data: { myLearningPlatformRole: 'SENIOR_MODERATOR' } })
      await loading
      http
        .expectOne(ACCOUNT_URL)
        .flush({ id: 'user-1', email: 'olena@example.com', firstName: 'Olena', lastName: 'Koval' })

      expect(store.status()).toBe('ready')
      expect(store.role()).toBe('SENIOR_MODERATOR')
      expect(store.account()).toEqual({ displayName: 'Olena Koval' })
      expect(store.userId()).toBe('user-1')
      expect(TestBed.inject(ACCESS_PORT).currentUserId()).toBe('user-1')
    })

    it('should keep the role when the account cannot be loaded', async () => {
      const { store, http } = setup()

      const loading = store.load()
      http.expectOne(GRAPHQL_URL).flush({ data: { myLearningPlatformRole: 'MODERATOR' } })
      await loading
      http.expectOne(ACCOUNT_URL).flush(null, { status: 500, statusText: 'Server Error' })

      expect(store.status()).toBe('ready')
      expect(store.account()).toBeNull()
    })

    it('should deny an account without a role and skip the account request', async () => {
      const { store, http } = setup()

      const loading = store.load()
      http.expectOne(GRAPHQL_URL).flush({ data: { myLearningPlatformRole: null } })
      await loading

      http.expectNone(ACCOUNT_URL)
      expect(store.status()).toBe('denied')
    })

    it('should mark the server unavailable when the role cannot be loaded', async () => {
      const { store, http } = setup()

      const loading = store.load()
      http.expectOne(GRAPHQL_URL).error(new ProgressEvent('error'))
      await loading

      expect(store.status()).toBe('unavailable')
      expect(store.role()).toBeNull()
    })

    it('should leave the status unknown when there is no session', async () => {
      const { store, http } = setup()

      const loading = store.load()
      http.expectOne(GRAPHQL_URL).flush({
        data: null,
        errors: [{ message: 'Unauthorized', extensions: { code: 'UNAUTHORIZED' } }],
      })
      http.expectOne('/api/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' })
      await loading

      expect(store.status()).toBe('unknown')
    })

    it('should leave unavailable once a later load finds the role', async () => {
      const { store, http } = setup()
      const failed = store.load()
      http.expectOne(GRAPHQL_URL).error(new ProgressEvent('error'))
      await failed

      const retried = store.load()
      http.expectOne(GRAPHQL_URL).flush({ data: { myLearningPlatformRole: 'MODERATOR' } })
      await retried
      http
        .expectOne(ACCOUNT_URL)
        .flush({ id: 'user-1', email: 'a@b.c', firstName: 'A', lastName: 'B' })

      expect(store.status()).toBe('ready')
    })
  })

  describe('clear', () => {
    it('should remove what the previous staff member opened from this browser', () => {
      localStorage.setItem(SESSION_STORAGE_KEYS.recentlyOpened, '[{"kind":"test"}]')
      localStorage.setItem(THEME_STORAGE_KEY, 'dark')
      const { store } = setup()

      store.clear()

      expect(localStorage.getItem(SESSION_STORAGE_KEYS.recentlyOpened)).toBeNull()
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    })

    it('should remove it when the interceptor ends the session', () => {
      localStorage.setItem(SESSION_STORAGE_KEYS.recentlyOpened, '[{"kind":"test"}]')
      setup()

      TestBed.inject(ACCESS_PORT).clearSession()

      expect(localStorage.getItem(SESSION_STORAGE_KEYS.recentlyOpened)).toBeNull()
    })
  })

  describe('access port', () => {
    it('should clear the role when the interceptor ends the session', () => {
      const { store } = setup()
      store.setRole('PLATFORM_ADMIN')

      TestBed.inject(ACCESS_PORT).clearSession()

      expect(store.role()).toBeNull()
      expect(store.status()).toBe('unknown')
    })

    it('should re-read the role once for parallel role errors', () => {
      const { store, http } = setup()
      store.setRole('SENIOR_MODERATOR')
      const port = TestBed.inject(ACCESS_PORT)

      port.downgrade('PLATFORM_ADMIN_REQUIRED')
      port.downgrade('SENIOR_MODERATION_ROLE_REQUIRED')

      expect(store.accessChanged()).toBe(true)
      http.expectOne(GRAPHQL_URL).flush({ data: { myLearningPlatformRole: 'MODERATOR' } })
      expect(store.role()).toBe('MODERATOR')
    })

    it('should run the access-loss flow when the roles screen reports an own-role change', () => {
      const { store, http } = setup()
      store.setRole('PLATFORM_ADMIN')

      TestBed.inject(ACCESS_PORT).reloadAccess()

      expect(store.accessChanged()).toBe(true)
      http.expectOne(GRAPHQL_URL).flush({ data: { myLearningPlatformRole: null } })
      expect(store.status()).toBe('denied')
    })

    it('should keep the role and the banner when the re-read fails', () => {
      const { store, http } = setup()
      store.setRole('SENIOR_MODERATOR')

      TestBed.inject(ACCESS_PORT).downgrade('SENIOR_MODERATION_ROLE_REQUIRED')
      http.expectOne(GRAPHQL_URL).error(new ProgressEvent('error'))

      expect(store.role()).toBe('SENIOR_MODERATOR')
      expect(store.accessChanged()).toBe(true)
    })
  })
})
