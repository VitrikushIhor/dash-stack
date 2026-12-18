import { inject, type Provider } from '@angular/core'
import { ACCESS_PORT, type AccessPort } from '../../shared/api'
import { AccessStore } from './access-store'

/** Connects the shared auth interceptor (§5.3) to the shell's `AccessStore`. */
export function provideAccessPort(): Provider {
  return {
    provide: ACCESS_PORT,
    useFactory: (): AccessPort => {
      const access = inject(AccessStore)
      return {
        downgrade: () => access.markAccessChanged(),
        clearSession: () => access.clear(),
      }
    },
  }
}
