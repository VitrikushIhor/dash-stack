import { TestBed } from '@angular/core/testing'
import { ACCESS_PORT } from '../../shared/api'
import { AccessStore } from './access-store'
import { provideAccessPort } from './provide-access-port'

function setup(): { store: InstanceType<typeof AccessStore> } {
  TestBed.configureTestingModule({ providers: [provideAccessPort()] })
  return { store: TestBed.inject(AccessStore) }
}

describe('AccessStore', () => {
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

  describe('access port', () => {
    it('should clear the role when the interceptor ends the session', () => {
      const { store } = setup()
      store.setRole('PLATFORM_ADMIN')

      TestBed.inject(ACCESS_PORT).clearSession()

      expect(store.role()).toBeNull()
      expect(store.status()).toBe('unknown')
    })

    it('should mark access as changed on a role error', () => {
      const { store } = setup()
      store.setRole('SENIOR_MODERATOR')

      TestBed.inject(ACCESS_PORT).downgrade('PLATFORM_ADMIN_REQUIRED')

      expect(store.accessChanged()).toBe(true)
    })
  })
})
