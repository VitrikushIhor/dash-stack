import { computed } from '@angular/core'
import { signalStoreFeature, withComputed, withState } from '@ngrx/signals'
import type { ApiError } from '../api'

export type RequestStatus = 'idle' | 'pending' | 'success' | 'error'

export type RequestStatusState = {
  status: RequestStatus
  error: ApiError | null
}

export const requestIdle = (): RequestStatusState => ({ status: 'idle', error: null })
export const requestPending = (): RequestStatusState => ({ status: 'pending', error: null })
export const requestSuccess = (): RequestStatusState => ({ status: 'success', error: null })
export const requestFailed = (error: ApiError): RequestStatusState => ({ status: 'error', error })

export function withRequestStatus() {
  return signalStoreFeature(
    withState<RequestStatusState>(requestIdle()),
    withComputed(({ status }) => ({
      isPending: computed(() => status() === 'pending'),
      isError: computed(() => status() === 'error'),
    }))
  )
}
