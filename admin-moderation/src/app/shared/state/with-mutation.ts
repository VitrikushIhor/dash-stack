import { rxMethod } from '@ngrx/signals/rxjs-interop'
import { patchState, signalStoreFeature, withMethods, withState } from '@ngrx/signals'
import { catchError, exhaustMap, map, of, pipe, tap, type Observable } from 'rxjs'
import { toApiError } from '../api'
import { createIdempotencyKeyTracker } from '../util'
import {
  requestFailed,
  requestPending,
  requestSuccess,
  withRequestStatus,
  type RequestStatusState,
} from './with-request-status'

export type MutationConfig<TValues, TResult, TReceipt> = {
  run: (values: TValues, idempotencyKey: string) => Observable<TResult>
  onSuccess: (result: TResult, values: TValues) => TReceipt
}

export type MutationState<TReceipt> = RequestStatusState & { receipt: TReceipt | null }

type MutationMethods<TName extends string, TValues> = { retry: () => void } & Record<
  TName,
  (values: TValues) => void
>

export function withMutation<TName extends string, TValues, TResult, TReceipt>(
  name: TName,
  configFactory: () => MutationConfig<TValues, TResult, TReceipt>
) {
  return signalStoreFeature(
    withRequestStatus(),
    withState<{ receipt: TReceipt | null }>({ receipt: null }),
    withMethods((store) => {
      const config = configFactory()
      const keys = createIdempotencyKeyTracker()
      let lastValues: { values: TValues } | null = null

      const execute = rxMethod<TValues>(
        pipe(
          exhaustMap((values) => {
            const key = keys.keyFor(values)
            patchState(store, requestPending(), { receipt: null })
            return config.run(values, key).pipe(
              map((result) => config.onSuccess(result, values)),
              tap((receipt) => {
                keys.release()
                patchState(store, requestSuccess(), { receipt })
              }),
              catchError((error: unknown) => {
                patchState(store, requestFailed(toApiError(error)))
                return of(null)
              })
            )
          })
        )
      )

      const submit = (values: TValues): void => {
        if (store.status() === 'pending') return
        lastValues = { values }
        execute(values)
      }

      return {
        [name]: submit,
        retry: () => {
          if (lastValues !== null) submit(lastValues.values)
        },
      } as MutationMethods<TName, TValues>
    })
  )
}
