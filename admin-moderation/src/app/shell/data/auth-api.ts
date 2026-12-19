import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { map, type Observable } from 'rxjs'

export const LOGIN_URL = '/api/auth/login'
export const LOGOUT_URL = '/api/auth/logout'

export type SignInCredentials = { email: string; password: string }

/**
 * Console sign-in and sign-out (ARCHITECTURE.md §9.1). The backend sets and clears the `httpOnly`
 * session cookies; the auth interceptor never refreshes or replays `/api/auth/*` calls.
 */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient)

  login(credentials: SignInCredentials): Observable<void> {
    return this.http.post<unknown>(LOGIN_URL, credentials).pipe(map(() => undefined))
  }

  logout(): Observable<void> {
    return this.http.post<unknown>(LOGOUT_URL, {}).pipe(map(() => undefined))
  }
}
