import { inject, type Provider } from '@angular/core'
import { ACCESS_PORT, type AccessPort } from '../../shared/api'
import { AccessStore } from './access-store'

/**
 * Connects the shared auth interceptor (§5.3) to the shell's `AccessStore`. Only role codes reach
 * `downgrade`; self-moderation codes stay a per-screen state and never come here.
 * `can` answers capability questions from domain screens with the shell's matrix.
 */
export function provideAccessPort(): Provider {
  return {
    provide: ACCESS_PORT,
    useFactory: (): AccessPort => {
      const access = inject(AccessStore)
      return {
        downgrade: () => access.reloadAfterRoleError(),
        clearSession: () => access.clear(),
        can: (capability) => access.can(capability),
      }
    },
  }
}
