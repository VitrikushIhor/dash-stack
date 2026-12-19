import { inject } from '@angular/core'
import { Router, type CanActivateFn } from '@angular/router'
import { HOME_PATH } from '../model'
import { AccessStore } from './access-store'

/**
 * `/sign-in` is public, but a user who already has a session goes to `/` (§9.1). A session
 * without a role then lands on `/denied` through the console guards.
 */
export const redirectSignedInUser: CanActivateFn = () =>
  inject(AccessStore).status() === 'unknown' ? true : inject(Router).parseUrl(HOME_PATH)
