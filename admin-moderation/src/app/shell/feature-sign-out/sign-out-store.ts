import { inject } from '@angular/core'
import { Router } from '@angular/router'
import { signalStore } from '@ngrx/signals'
import { toast } from '@spartan-ng/brain/sonner'
import { tap } from 'rxjs'
import { SIGN_IN_PATH } from '../../shared/api'
import { withMutation } from '../../shared/state'
import { AccessStore, AuthApi } from '../data'
import { SIGN_IN_COPY } from '../model'

/**
 * "Sign out" from the sidebar account menu and from `/denied` (§9.1). On success every store is
 * cleared: `AccessStore` here, and the feature stores die with their routes when the router
 * leaves the console for `/sign-in`. A failed call shows a toast and keeps the session.
 *
 * Its own module, not `shell/data`: `app.config.ts` imports `shell/data` eagerly, and the toast and
 * `withMutation` code would otherwise land in the initial bundle.
 */
export const SignOutStore = signalStore(
  withMutation<'signOut', void, void, null>('signOut', () => {
    const auth = inject(AuthApi)
    const access = inject(AccessStore)
    const router = inject(Router)
    return {
      run: () => auth.logout().pipe(tap({ error: () => toast.error(SIGN_IN_COPY.signOutFailed) })),
      onSuccess: () => {
        access.clear()
        void router.navigateByUrl(SIGN_IN_PATH)
        return null
      },
    }
  })
)
