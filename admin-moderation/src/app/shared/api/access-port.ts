import { InjectionToken } from '@angular/core'
import type { RoleErrorCode } from './error-codes'

export type AccessPort = {
  downgrade(code: RoleErrorCode): void
  clearSession(): void
}

const noopAccessPort: AccessPort = {
  downgrade: () => undefined,
  clearSession: () => undefined,
}

export const ACCESS_PORT = new InjectionToken<AccessPort>('am.access-port', {
  providedIn: 'root',
  factory: () => noopAccessPort,
})
