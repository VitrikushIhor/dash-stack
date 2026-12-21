import { inject } from '@angular/core'
import { Router, type CanMatchFn, type UrlSegment, type UrlTree } from '@angular/router'
import { RETURN_URL_PARAM, SIGN_IN_PATH } from '../../shared/api'
import { DENIED_PATH, HOME_PATH, UNAVAILABLE_PATH, type Capability } from '../model'
import { AccessStore } from './access-store'

function signInWithReturnUrl(router: Router, segments: readonly UrlSegment[]): UrlTree {
  const requested = router.currentNavigation()?.extractedUrl
  const returnUrl = requested
    ? router.serializeUrl(requested)
    : `/${segments.map((segment) => segment.path).join('/')}`
  return router.createUrlTree([SIGN_IN_PATH], { queryParams: { [RETURN_URL_PARAM]: returnUrl } })
}

/**
 * `canMatch` guard for a route that needs `capability` (ARCHITECTURE.md §4, §9). Without a
 * session the user goes to `/sign-in?returnUrl=<requested path>`; with a session but no role to
 * `/denied`; when the server could not be reached to `/unavailable`; with a role that lacks the capability the route never matches and the user goes to `/`.
 */
export function canMatchCapability(capability: Capability): CanMatchFn {
  return (_route, segments) => {
    const access = inject(AccessStore)
    const router = inject(Router)
    if (access.can(capability)) return true
    switch (access.status()) {
      case 'unknown':
        return signInWithReturnUrl(router, segments)
      case 'denied':
        return router.parseUrl(DENIED_PATH)
      case 'unavailable':
        return router.parseUrl(UNAVAILABLE_PATH)
      case 'ready':
        return router.parseUrl(HOME_PATH)
    }
  }
}
