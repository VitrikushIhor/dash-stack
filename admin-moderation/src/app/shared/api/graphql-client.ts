import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { map, type Observable } from 'rxjs'
import type { TypedDocumentString } from '../generated'
import { GRAPHQL_URL, parseGraphqlResponse } from './graphql-envelope'

@Injectable({ providedIn: 'root' })
export class GraphqlClient {
  private readonly http = inject(HttpClient)

  request<TResult, TVariables>(
    document: TypedDocumentString<TResult, TVariables>,
    variables: TVariables
  ): Observable<TResult> {
    return this.http
      .post<unknown>(GRAPHQL_URL, { query: document.toString(), variables })
      .pipe(map((body) => parseGraphqlResponse<TResult>(body)))
  }
}
