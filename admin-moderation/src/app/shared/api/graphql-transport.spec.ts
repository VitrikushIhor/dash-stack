import { HttpClient, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TypedDocumentString } from '../generated'
import { ACCESS_PORT, type AccessPort } from './access-port'
import { ApiError } from './api-error'
import { authInterceptor, REQUEST_TIMEOUT_MS } from './auth-interceptor'
import { ERROR_CODES } from './error-codes'
import { GraphqlClient } from './graphql-client'

type RoleData = { myLearningPlatformRole: string | null }
type RoleVariables = Record<string, never>

const RoleDocument = new TypedDocumentString<RoleData, RoleVariables>(
  'query MyLearningPlatformRole { myLearningPlatformRole }'
)

type Outcome = { value?: RoleData; error?: ApiError; completed: boolean }

describe('GraphqlClient with the auth interceptor', () => {
  const access = {
    downgrade: vi.fn<AccessPort['downgrade']>(),
    clearSession: vi.fn<AccessPort['clearSession']>(),
    can: vi.fn<AccessPort['can']>(),
  }
  let http: HttpTestingController
  let client: GraphqlClient
  let router: Router

  function send(): Outcome {
    const outcome: Outcome = { completed: false }
    client.request(RoleDocument, {}).subscribe({
      next: (value) => (outcome.value = value),
      error: (error: ApiError) => (outcome.error = error),
      complete: () => (outcome.completed = true),
    })
    return outcome
  }

  function graphqlError(code: string, message = 'Rejected'): object {
    return { data: null, errors: [{ message, extensions: { code } }] }
  }

  beforeEach(async () => {
    access.downgrade.mockReset()
    access.clearSession.mockReset()
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', children: [] }]),
        { provide: ACCESS_PORT, useValue: access },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    client = TestBed.inject(GraphqlClient)
    router = TestBed.inject(Router)
    await router.navigateByUrl('/tests/abc?tab=1')
  })

  afterEach(() => {
    vi.useRealTimers()
    http.verify()
  })

  describe('envelope handling', () => {
    it('should_post_the_query_and_variables_and_return_the_data', () => {
      const outcome = send()

      const request = http.expectOne('/graphql')
      expect(request.request.method).toBe('POST')
      expect(request.request.body).toEqual({
        query: 'query MyLearningPlatformRole { myLearningPlatformRole }',
        variables: {},
      })
      request.flush({ data: { myLearningPlatformRole: 'MODERATOR' } })

      expect(outcome.value).toEqual({ myLearningPlatformRole: 'MODERATOR' })
      expect(outcome.completed).toBe(true)
    })

    it('should_accept_a_null_field_inside_data', () => {
      const outcome = send()

      http.expectOne('/graphql').flush({ data: { myLearningPlatformRole: null } })

      expect(outcome.value).toEqual({ myLearningPlatformRole: null })
    })

    it('should_map_a_graphql_error_to_an_api_error_with_the_backend_code', () => {
      const outcome = send()

      http
        .expectOne('/graphql')
        .flush(graphqlError(ERROR_CODES.INVALID_MODERATION_REVIEW_REASON, 'Reason is invalid'))

      expect(outcome.value).toBeUndefined()
      expect(outcome.error).toBeInstanceOf(ApiError)
      expect(outcome.error?.code).toBe('INVALID_MODERATION_REVIEW_REASON')
      expect(outcome.error?.message).toBe('Reason is invalid')
    })

    it('should_fail_when_partial_data_arrives_together_with_errors', () => {
      const outcome = send()

      http.expectOne('/graphql').flush({
        data: { myLearningPlatformRole: 'MODERATOR' },
        errors: [{ message: 'Partial', extensions: { code: ERROR_CODES.NOT_FOUND } }],
      })

      expect(outcome.value).toBeUndefined()
      expect(outcome.error?.code).toBe('NOT_FOUND')
    })

    it('should_fail_with_an_invalid_response_when_data_is_missing', () => {
      const outcome = send()

      http.expectOne('/graphql').flush({})

      expect(outcome.error?.code).toBe(ERROR_CODES.INVALID_RESPONSE)
    })

    it('should_fail_with_an_invalid_response_when_the_body_is_not_an_object', () => {
      const outcome = send()

      http.expectOne('/graphql').flush('oops')

      expect(outcome.error?.code).toBe(ERROR_CODES.INVALID_RESPONSE)
    })

    it('should_keep_the_error_without_a_code_when_the_backend_sends_none', () => {
      const outcome = send()

      http.expectOne('/graphql').flush({ errors: [{ message: 'Boom' }] })

      expect(outcome.error?.message).toBe('Boom')
      expect(outcome.error?.code).toBeUndefined()
    })
  })

  describe('transport failures', () => {
    it('should_map_a_network_error_to_the_network_error_code', () => {
      const outcome = send()

      http.expectOne('/graphql').error(new ProgressEvent('error'))

      expect(outcome.error?.code).toBe(ERROR_CODES.NETWORK_ERROR)
      expect(outcome.error?.status).toBe(0)
    })

    it('should_map_an_http_error_body_to_the_api_error_message_code_and_status', () => {
      const outcome = send()

      http
        .expectOne('/graphql')
        .flush(
          { message: 'Request origin is not trusted', code: 'FORBIDDEN' },
          { status: 403, statusText: 'Forbidden' }
        )

      expect(outcome.error?.status).toBe(403)
      expect(outcome.error?.code).toBe('FORBIDDEN')
      expect(outcome.error?.message).toBe('Request origin is not trusted')
    })

    it('should_time_out_after_35_seconds_without_a_response', async () => {
      vi.useFakeTimers()
      const outcome = send()
      http.expectOne('/graphql')

      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1)
      expect(outcome.error).toBeUndefined()
      await vi.advanceTimersByTimeAsync(1)

      expect(outcome.error?.code).toBe(ERROR_CODES.TIMEOUT)
      expect(REQUEST_TIMEOUT_MS).toBe(35_000)
    })
  })

  describe('role errors', () => {
    it.each([
      ERROR_CODES.MODERATION_ROLE_REQUIRED,
      ERROR_CODES.PLATFORM_ADMIN_REQUIRED,
      ERROR_CODES.SENIOR_MODERATION_ROLE_REQUIRED,
      ERROR_CODES.SENIOR_MODERATION_ROLE_REQUIRED_FOR_BLOCK,
      ERROR_CODES.SENIOR_MODERATION_ROLE_REQUIRED_FOR_RESOLUTION,
    ])('should_forward_%s_to_the_access_port_and_still_fail_the_request', (code) => {
      const outcome = send()

      http.expectOne('/graphql').flush(graphqlError(code))

      expect(access.downgrade).toHaveBeenCalledExactlyOnceWith(code)
      expect(outcome.error?.code).toBe(code)
      expect(access.clearSession).not.toHaveBeenCalled()
    })

    it('should_not_forward_self_moderation_codes_to_the_access_port', () => {
      const outcome = send()

      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.SELF_MODERATION_REVIEW))

      expect(access.downgrade).not.toHaveBeenCalled()
      expect(outcome.error?.code).toBe('SELF_MODERATION_REVIEW')
    })

    it('should_forward_a_role_code_sent_as_a_generic_code_with_the_backend_message', () => {
      const outcome = send()

      http
        .expectOne('/graphql')
        .flush(graphqlError('FORBIDDEN', 'Learning platform moderation role required'))

      expect(access.downgrade).toHaveBeenCalledExactlyOnceWith('MODERATION_ROLE_REQUIRED')
      expect(outcome.error?.code).toBe('MODERATION_ROLE_REQUIRED')
    })

    it('should_forward_a_role_code_from_an_http_error_body', () => {
      send()

      http
        .expectOne('/graphql')
        .flush(
          { code: ERROR_CODES.PLATFORM_ADMIN_REQUIRED },
          { status: 403, statusText: 'Forbidden' }
        )

      expect(access.downgrade).toHaveBeenCalledExactlyOnceWith('PLATFORM_ADMIN_REQUIRED')
    })
  })

  describe('session refresh', () => {
    it('should_refresh_once_and_replay_the_request_after_an_unauthorized_envelope', () => {
      const outcome = send()

      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED, 'Unauthorized'))
      expect(outcome.error).toBeUndefined()
      const refresh = http.expectOne('/api/auth/refresh')
      expect(refresh.request.method).toBe('POST')
      refresh.flush({})
      http.expectOne('/graphql').flush({ data: { myLearningPlatformRole: 'SENIOR_MODERATOR' } })

      expect(outcome.value).toEqual({ myLearningPlatformRole: 'SENIOR_MODERATOR' })
      expect(access.clearSession).not.toHaveBeenCalled()
    })

    it('should_refresh_after_an_http_401_response', () => {
      const outcome = send()

      http
        .expectOne('/graphql')
        .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' })
      http.expectOne('/api/auth/refresh').flush({})
      http.expectOne('/graphql').flush({ data: { myLearningPlatformRole: null } })

      expect(outcome.value).toEqual({ myLearningPlatformRole: null })
    })

    it('should_share_one_refresh_between_two_parallel_unauthorized_requests', () => {
      const first = send()
      const second = send()

      const [firstRequest, secondRequest] = http.match('/graphql')
      firstRequest.flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      secondRequest.flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http.expectOne('/api/auth/refresh').flush({})
      const replays = http.match('/graphql')
      expect(replays).toHaveLength(2)
      replays.forEach((replay) => replay.flush({ data: { myLearningPlatformRole: 'MODERATOR' } }))

      expect(first.value).toEqual({ myLearningPlatformRole: 'MODERATOR' })
      expect(second.value).toEqual({ myLearningPlatformRole: 'MODERATOR' })
    })

    it('should_not_refresh_a_second_time_when_the_replay_is_unauthorized_again', () => {
      const outcome = send()

      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http.expectOne('/api/auth/refresh').flush({})
      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED))

      expect(outcome.error?.code).toBe(ERROR_CODES.UNAUTHORIZED)
      http.expectNone('/api/auth/refresh')
      expect(access.clearSession).toHaveBeenCalledTimes(1)
    })

    it('should_end_the_session_once_when_every_replay_is_unauthorized_again', () => {
      send()
      send()

      const [firstRequest, secondRequest] = http.match('/graphql')
      firstRequest.flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      secondRequest.flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http.expectOne('/api/auth/refresh').flush({})
      http
        .match('/graphql')
        .forEach((replay) => replay.flush(graphqlError(ERROR_CODES.UNAUTHORIZED)))

      expect(access.clearSession).toHaveBeenCalledTimes(1)
    })

    it.each([
      {
        name: 'a lost connection',
        respond: () => new ProgressEvent('error'),
        code: 'NETWORK_ERROR',
      },
      {
        name: 'a server error',
        respond: () => ({ status: 503, statusText: 'Unavailable' }),
        code: undefined,
      },
    ])('should_keep_the_session_when_the_refresh_fails_with_$name', ({ respond, code }) => {
      const outcome = send()

      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      const refresh = http.expectOne('/api/auth/refresh')
      const failure = respond()
      if (failure instanceof ProgressEvent) refresh.error(failure)
      else refresh.flush({}, failure)

      expect(outcome.error?.code).toBe(code)
      expect(outcome.error?.code).not.toBe(ERROR_CODES.UNAUTHORIZED)
      expect(access.clearSession).not.toHaveBeenCalled()
      http.expectNone('/graphql')
    })

    it('should_refresh_again_for_a_later_request_after_a_refresh_that_could_not_connect', () => {
      send()
      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http.expectOne('/api/auth/refresh').error(new ProgressEvent('error'))

      const retry = send()
      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http.expectOne('/api/auth/refresh').flush({})
      http.expectOne('/graphql').flush({ data: { myLearningPlatformRole: 'MODERATOR' } })

      expect(retry.value).toEqual({ myLearningPlatformRole: 'MODERATOR' })
    })

    it('should_fail_every_waiting_request_and_clear_the_session_once_when_refresh_fails', () => {
      const first = send()
      const second = send()

      const [firstRequest, secondRequest] = http.match('/graphql')
      firstRequest.flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      secondRequest.flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http
        .expectOne('/api/auth/refresh')
        .flush({ message: 'Session expired' }, { status: 401, statusText: 'Unauthorized' })

      expect(first.error?.code).toBe(ERROR_CODES.UNAUTHORIZED)
      expect(second.error?.code).toBe(ERROR_CODES.UNAUTHORIZED)
      expect(access.clearSession).toHaveBeenCalledTimes(1)
      http.expectNone('/graphql')
    })

    it('should_send_the_user_to_sign_in_with_the_current_path_as_return_url', async () => {
      const navigate = vi.spyOn(router, 'navigate')
      send()

      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http
        .expectOne('/api/auth/refresh')
        .flush({ message: 'Session expired' }, { status: 401, statusText: 'Unauthorized' })

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/sign-in'], {
        queryParams: { returnUrl: '/tests/abc?tab=1' },
      })
      await router.navigateByUrl('/sign-in?returnUrl=%2Ftests%2Fabc%3Ftab%3D1')
      expect(router.url).toBe('/sign-in?returnUrl=%2Ftests%2Fabc%3Ftab%3D1')
    })

    it('should_not_add_a_return_url_when_the_user_is_already_on_sign_in', async () => {
      await router.navigateByUrl('/sign-in')
      const navigate = vi.spyOn(router, 'navigate')
      send()

      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http.expectOne('/api/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' })

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/sign-in'], { queryParams: undefined })
    })

    it('should_not_refresh_or_replay_a_401_from_the_login_endpoint', () => {
      const failures: ApiError[] = []
      TestBed.inject(HttpClient)
        .post('/api/auth/login', { email: 'a@b.c', password: 'wrong' })
        .subscribe({ error: (error: ApiError) => failures.push(error) })

      http
        .expectOne('/api/auth/login')
        .flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' })

      expect(failures[0]?.status).toBe(401)
      expect(failures[0]?.message).toBe('Invalid credentials')
      http.expectNone('/api/auth/refresh')
      expect(access.clearSession).not.toHaveBeenCalled()
    })

    it('should_not_replay_the_refresh_call_itself_when_it_answers_401', () => {
      send()

      http.expectOne('/graphql').flush(graphqlError(ERROR_CODES.UNAUTHORIZED))
      http.expectOne('/api/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' })

      http.expectNone('/api/auth/refresh')
      expect(access.clearSession).toHaveBeenCalledTimes(1)
    })
  })
})
