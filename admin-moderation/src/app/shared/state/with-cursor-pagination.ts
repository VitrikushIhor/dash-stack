import { computed } from '@angular/core'
import {
  patchState,
  signalStoreFeature,
  type,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals'
import { rxMethod } from '@ngrx/signals/rxjs-interop'
import { catchError, of, pipe, switchMap, tap, type Observable } from 'rxjs'
import { toApiError } from '../api'
import {
  requestFailed,
  requestIdle,
  requestPending,
  requestSuccess,
  type RequestStatusState,
} from './with-request-status'

export type CursorPage<TItem> = {
  items: readonly TItem[]
  hasNextPage: boolean
  endCursor: string | null
  scopeRevision?: string | null
}

export type CursorPageRequest = {
  cursor: string | null
  pageSize: number
}

export type CursorPaginationConfig<TItem> = {
  load: (request: CursorPageRequest) => Observable<CursorPage<TItem>>
  pageSize: number
}

export type CursorPaginationState<TItem> = {
  items: readonly TItem[]
  hasNextPage: boolean
  endCursor: string | null
  scopeRevision: string | null
  lineageChanged: boolean
}

function emptyPages<TItem>(): CursorPaginationState<TItem> {
  return {
    items: [],
    hasNextPage: false,
    endCursor: null,
    scopeRevision: null,
    lineageChanged: false,
  }
}

export function withCursorPagination<TItem>(configFactory: () => CursorPaginationConfig<TItem>) {
  return signalStoreFeature(
    { state: type<RequestStatusState>() },
    withState<CursorPaginationState<TItem>>(emptyPages<TItem>()),
    withComputed(({ items }) => ({
      itemCount: computed(() => items().length),
    })),
    withMethods((store) => {
      const config = configFactory()

      const fetchPage = rxMethod<string | null>(
        pipe(
          tap(() => patchState(store, requestPending())),
          switchMap((cursor) =>
            config.load({ cursor, pageSize: config.pageSize }).pipe(
              tap((page) => {
                const revision = page.scopeRevision ?? null
                const first = cursor === null
                if (!first && store.scopeRevision() !== revision) {
                  patchState(store, requestSuccess(), { lineageChanged: true })
                  return
                }
                patchState(store, requestSuccess(), {
                  items: first ? [...page.items] : [...store.items(), ...page.items],
                  hasNextPage: page.hasNextPage,
                  endCursor: page.endCursor,
                  scopeRevision: first ? revision : store.scopeRevision(),
                })
              }),
              catchError((error: unknown) => {
                patchState(store, requestFailed(toApiError(error)))
                return of(null)
              })
            )
          )
        )
      )

      return {
        loadMore: (): void => {
          if (store.status() === 'pending' || store.lineageChanged()) return
          if (store.status() === 'success' && !store.hasNextPage()) return
          fetchPage(store.endCursor())
        },
        reset: (): void => {
          patchState(store, emptyPages<TItem>(), requestIdle())
          fetchPage(null)
        },
      }
    })
  )
}
