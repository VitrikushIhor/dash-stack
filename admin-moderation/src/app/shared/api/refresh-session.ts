import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Router } from '@angular/router'
import { finalize, map, shareReplay, tap, type Observable } from 'rxjs'
import { ACCESS_PORT } from './access-port'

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

  refresh(): Observable<void> {
    this.inFlight ??= this.http.post<unknown>(REFRESH_URL, {}).pipe(
      map(() => undefined),
      tap({ error: () => this.endSession() }),
      finalize(() => (this.inFlight = undefined)),
      shareReplay({ bufferSize: 1, refCount: false })
    )
    return this.inFlight
  }

  private endSession(): void {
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
