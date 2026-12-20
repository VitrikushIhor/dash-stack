import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Router } from '@angular/router'
import { finalize, map, shareReplay, tap, type Observable } from 'rxjs'
import { ACCESS_PORT } from './access-port'
import { isTransientFailure, toApiError } from './to-api-error'

export const REFRESH_URL = '/api/auth/refresh'
export const SIGN_IN_PATH = '/sign-in'
/** Query parameter of `/sign-in` with the path to return to after signing in (§9.1). */
export const RETURN_URL_PARAM = 'returnUrl'

@Injectable({ providedIn: 'root' })
export class RefreshSession {
  private readonly http = inject(HttpClient)
  private readonly router = inject(Router)
  private readonly access = inject(ACCESS_PORT)
  private inFlight: Observable<void> | undefined
  private sessionEnded = false

  /**
   * One refresh call shared by every request that waits for it. Only a refresh the server rejects
   * ends the session: a lost connection, a timeout or a server error says nothing about the
   * cookies, so the user stays on the page (and keeps what they typed) and can retry.
   */
  refresh(): Observable<void> {
    if (this.inFlight === undefined) {
      this.sessionEnded = false
      this.inFlight = this.http.post<unknown>(REFRESH_URL, {}).pipe(
        map(() => undefined),
        tap({
          error: (error: unknown) => {
            if (!isTransientFailure(toApiError(error))) this.endSession()
          },
        }),
        finalize(() => (this.inFlight = undefined)),
        shareReplay({ bufferSize: 1, refCount: false })
      )
    }
    return this.inFlight
  }

  /** The refreshed session was rejected again: ends it once, however many requests report it. */
  expire(): void {
    if (!this.sessionEnded) this.endSession()
  }

  private endSession(): void {
    this.sessionEnded = true
    this.access.clearSession()
    // Before the first navigation (the startup role load) the requested path is not known yet;
    // the guards of the initial navigation send the user to sign-in with it instead.
    if (!this.router.navigated) return
    const current = this.router.url
    const onSignIn = current === SIGN_IN_PATH || current.startsWith(`${SIGN_IN_PATH}?`)
    void this.router.navigate([SIGN_IN_PATH], {
      queryParams: onSignIn ? undefined : { [RETURN_URL_PARAM]: current },
    })
  }
}
