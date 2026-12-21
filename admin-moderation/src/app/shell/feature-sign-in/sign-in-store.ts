import { inject } from '@angular/core'
import { Router } from '@angular/router'
import { patchState, signalStore, withMethods } from '@ngrx/signals'
import { rxMethod } from '@ngrx/signals/rxjs-interop'
import { EMPTY, catchError, exhaustMap, from, map, pipe, switchMap, tap } from 'rxjs'
import { ApiError, ERROR_CODES, toApiError } from '../../shared/api'
import {
  requestFailed,
  requestPending,
  requestSuccess,
  withRequestStatus,
} from '../../shared/state'
import { AccessStore, AuthApi, type AccessStatus, type SignInCredentials } from '../data'
import { DENIED_PATH, safeReturnUrl } from '../model'

type SignInRequest = { credentials: SignInCredentials; returnUrl: string | undefined }

function destinationFor(status: AccessStatus, returnUrl: string | undefined): string {
  switch (status) {
    case 'ready':
      return safeReturnUrl(returnUrl)
    case 'denied':
      return DENIED_PATH
    case 'unknown':
    case 'unavailable':
      // Signed in, but the role could not be read: the guards would only send the user back here.
      throw new ApiError('The role could not be loaded.', { code: ERROR_CODES.NETWORK_ERROR })
  }
}

/**
 * `/sign-in` (§9.1): `POST /api/auth/login`, then the startup role load (§9), then the safe return
 * URL, `/` or `/denied`. `exhaustMap` ignores a second submit while one is in flight.
 *
 * Not `withMutation`: login is not idempotency-keyed, and `withMutation` keeps the submitted values
 * for Retry, while the password must not outlive the request.
 */
export const SignInStore = signalStore(
  withRequestStatus(),
  withMethods((store) => {
    const auth = inject(AuthApi)
    const access = inject(AccessStore)
    const router = inject(Router)

    const run = rxMethod<SignInRequest>(
      pipe(
        exhaustMap(({ credentials, returnUrl }) => {
          patchState(store, requestPending())
          return auth.login(credentials).pipe(
            switchMap(() => from(access.load())),
            map(() => destinationFor(access.status(), returnUrl)),
            switchMap((destination) => from(router.navigateByUrl(destination))),
            tap(() => patchState(store, requestSuccess())),
            catchError((error: unknown) => {
              patchState(store, requestFailed(toApiError(error)))
              return EMPTY
            })
          )
        })
      )
    )

    return {
      signIn(credentials: SignInCredentials, returnUrl: string | undefined): void {
        if (store.isPending()) return
        run({ credentials, returnUrl })
      },
    }
  })
)
