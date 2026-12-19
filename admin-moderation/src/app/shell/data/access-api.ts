import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { map, type Observable } from 'rxjs'
import { GraphqlClient } from '../../shared/api'
import { MyLearningPlatformRoleDocument } from '../../shared/generated'
import { isPlatformRole, toAccountProfile, type AccountProfile, type PlatformRole } from '../model'

/** Profile of the signed-in user, shared with the main app (`MeController`). */
export const ACCOUNT_URL = '/api/me'

/** Reads the staff role (AM-B1) and the footer account for `AccessStore`. */
@Injectable({ providedIn: 'root' })
export class AccessApi {
  private readonly graphql = inject(GraphqlClient)
  private readonly http = inject(HttpClient)

  /** `myLearningPlatformRole`; an unknown value counts as no role. */
  loadRole(): Observable<PlatformRole | null> {
    return this.graphql
      .request(MyLearningPlatformRoleDocument, {})
      .pipe(
        map(({ myLearningPlatformRole }) =>
          isPlatformRole(myLearningPlatformRole) ? myLearningPlatformRole : null
        )
      )
  }

  /** The footer account and the user's own ID from `GET /api/me`. */
  loadAccount(): Observable<AccountProfile> {
    return this.http.get<unknown>(ACCOUNT_URL).pipe(map(toAccountProfile))
  }
}
