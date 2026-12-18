import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { ApplicationRef, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TypedDocumentString } from '../generated'
import { ApiError } from './api-error'
import { authInterceptor } from './auth-interceptor'
import { ERROR_CODES } from './error-codes'
import { gqlResource } from './gql-resource'

type CaseData = { id: string }
type CaseVariables = { id: string }

const CaseDocument = new TypedDocumentString<CaseData, CaseVariables>('query Case($id: ID!) { id }')

describe('gqlResource', () => {
  let http: HttpTestingController

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    })
    http = TestBed.inject(HttpTestingController)
  })

  it('should_skip_the_request_while_the_variables_are_undefined', async () => {
    const variables = signal<CaseVariables | undefined>(undefined)
    const resource = TestBed.runInInjectionContext(() => gqlResource(CaseDocument, variables))

    TestBed.tick()
    await Promise.resolve()

    http.expectNone('/graphql')
    expect(resource.status()).toBe('idle')
    expect(resource.value()).toBeUndefined()
  })

  it('should_post_once_variables_are_defined_and_expose_the_data', async () => {
    const variables = signal<CaseVariables | undefined>(undefined)
    const resource = TestBed.runInInjectionContext(() => gqlResource(CaseDocument, variables))

    variables.set({ id: 'case-1' })
    TestBed.tick()
    const request = await vi.waitFor(() => http.expectOne('/graphql'))
    expect(request.request.body).toEqual({
      query: 'query Case($id: ID!) { id }',
      variables: { id: 'case-1' },
    })
    request.flush({ data: { id: 'case-1' } })
    await TestBed.inject(ApplicationRef).whenStable()

    expect(resource.value()).toEqual({ id: 'case-1' })
    expect(resource.status()).toBe('resolved')
  })

  it('should_report_partial_data_with_errors_as_a_failure_with_the_backend_code', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      gqlResource(CaseDocument, () => ({ id: 'case-1' }))
    )

    TestBed.tick()
    const request = await vi.waitFor(() => http.expectOne('/graphql'))
    request.flush({
      data: { id: 'case-1' },
      errors: [{ message: 'Gone', extensions: { code: ERROR_CODES.NOT_FOUND } }],
    })
    await TestBed.inject(ApplicationRef).whenStable()

    expect(resource.status()).toBe('error')
    expect(resource.error()).toBeInstanceOf(ApiError)
    expect(resource.error()).toMatchObject({ code: 'NOT_FOUND' })
  })
})
