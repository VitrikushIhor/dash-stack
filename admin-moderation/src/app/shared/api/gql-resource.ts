import { httpResource, type HttpResourceRef } from '@angular/common/http'
import type { Injector } from '@angular/core'
import type { TypedDocumentString } from '../generated'
import { GRAPHQL_URL, parseGraphqlResponse } from './graphql-envelope'

export function gqlResource<TResult, TVariables>(
  document: TypedDocumentString<TResult, TVariables>,
  variables: () => TVariables | undefined,
  options?: { injector?: Injector }
): HttpResourceRef<TResult | undefined> {
  return httpResource<TResult>(
    () => {
      const current = variables()
      if (current === undefined) return undefined
      return {
        url: GRAPHQL_URL,
        method: 'POST',
        body: { query: document.toString(), variables: current },
      }
    },
    { parse: (body) => parseGraphqlResponse<TResult>(body), injector: options?.injector }
  )
}
