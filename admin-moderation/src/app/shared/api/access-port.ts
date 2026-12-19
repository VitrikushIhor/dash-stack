import { InjectionToken } from '@angular/core'
import type { RoleErrorCode } from './error-codes'

/**
 * Capabilities a domain screen may ask about (ARCHITECTURE.md §9). The shell's capability matrix
 * implements them; domains never import the shell, so they read them through this port.
 */
export type AccessCapability =
  | 'canReview'
  | 'canPreviewLineage'
  | 'canBlock'
  | 'canResolve'
  | 'canPurge'
  | 'canManageRoles'
  | 'canReadAudit'

export type AccessPort = {
  downgrade(code: RoleErrorCode): void
  clearSession(): void
  /** Reads the current role signal, so a `computed` that calls it follows role changes. */
  can(capability: AccessCapability): boolean
}

const noopAccessPort: AccessPort = {
  downgrade: () => undefined,
  clearSession: () => undefined,
  can: () => false,
}

export const ACCESS_PORT = new InjectionToken<AccessPort>('am.access-port', {
  providedIn: 'root',
  factory: () => noopAccessPort,
})
