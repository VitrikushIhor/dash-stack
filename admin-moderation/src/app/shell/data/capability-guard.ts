import { inject } from '@angular/core'
import { Router, type CanMatchFn } from '@angular/router'
import { DENIED_PATH, HOME_PATH, type Capability } from '../model'
import { AccessStore } from './access-store'

/**
 * `canMatch` guard for a route that needs `capability` (ARCHITECTURE.md §4). Without a role the
 * user goes to `/denied`; with a role that lacks the capability the route never matches and the
 * user goes to `/`.
 */
export function canMatchCapability(capability: Capability): CanMatchFn {
  return () => {
    const access = inject(AccessStore)
    if (access.can(capability)) return true
    return inject(Router).parseUrl(access.role() === null ? DENIED_PATH : HOME_PATH)
  }
}
