import { HttpResponse, type HttpEvent, type HttpInterceptorFn } from '@angular/common/http'
import { inject } from '@angular/core'
import {
  catchError,
  mergeMap,
  of,
  switchMap,
  takeUntil,
  throwError,
  timer,
  type Observable,
} from 'rxjs'
import { ACCESS_PORT } from './access-port'
import { ApiError } from './api-error'
import { ERROR_CODES, isRoleErrorCode } from './error-codes'
import { readFirstEnvelopeError } from './graphql-envelope'
import { RefreshSession } from './refresh-session'
import { createTimeoutError, isTransientFailure, toApiError } from './to-api-error'

export const REQUEST_TIMEOUT_MS = 35_000
const AUTH_API_PREFIX = '/api/auth/'

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const access = inject(ACCESS_PORT)
  const refreshSession = inject(RefreshSession)

  const inspectEnvelope = (event: HttpEvent<unknown>): Observable<HttpEvent<unknown>> => {
    if (!(event instanceof HttpResponse)) return of(event)
    const envelopeError = readFirstEnvelopeError(event.body)
    if (envelopeError?.code === ERROR_CODES.UNAUTHORIZED) {
      return throwError(
        () => new ApiError(envelopeError.message, { code: ERROR_CODES.UNAUTHORIZED, status: 401 })
      )
    }
    if (isRoleErrorCode(envelopeError?.code)) access.downgrade(envelopeError.code)
    return of(event)
  }

  const attempt$ = next(req).pipe(
    takeUntil(timer(REQUEST_TIMEOUT_MS).pipe(mergeMap(() => throwError(createTimeoutError)))),
    mergeMap((event) => inspectEnvelope(event)),
    catchError((error: unknown) => throwError(() => toApiError(error))),
    catchError((error: ApiError) => {
      if (isRoleErrorCode(error.code)) access.downgrade(error.code)
      return throwError(() => error)
    })
  )

  if (req.url.startsWith(AUTH_API_PREFIX)) return attempt$

  const expireOnUnauthorized = (error: ApiError): Observable<never> => {
    if (error.code === ERROR_CODES.UNAUTHORIZED) refreshSession.expire()
    return throwError(() => error)
  }

  return attempt$.pipe(
    catchError((error: ApiError) =>
      error.code === ERROR_CODES.UNAUTHORIZED
        ? refreshSession.refresh().pipe(
            catchError((refreshError: unknown) => {
              const failure = toApiError(refreshError)
              return throwError(() => (isTransientFailure(failure) ? failure : error))
            }),
            switchMap(() => attempt$.pipe(catchError(expireOnUnauthorized)))
          )
        : throwError(() => error)
    )
  )
}
