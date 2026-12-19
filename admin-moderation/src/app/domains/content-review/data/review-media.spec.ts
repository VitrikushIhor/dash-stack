import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { ApplicationRef, Injector, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authInterceptor } from '../../../shared/api'
import { reviewMedia, type ReviewMediaRequest } from './review-media'

const MEDIA_URL = '/api/learning/media/asset-1/review/topics/topic-1'

describe('reviewMedia', () => {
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
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/asset-1')
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)
  })

  afterEach(() => vi.restoreAllMocks())

  function load(request: ReviewMediaRequest) {
    const injector = Injector.create({ providers: [], parent: TestBed.inject(Injector) })
    const media = reviewMedia(signal(request), { injector })
    TestBed.tick()
    return { media, injector }
  }

  it('should POST to the moderation media endpoint without a reason in the URL', async () => {
    const { media } = load({ assetId: 'asset-1', topicId: 'topic-1', reason: 'Checking a report' })

    const request = await vi.waitFor(() => http.expectOne(MEDIA_URL))
    expect(request.request.method).toBe('POST')
    expect(request.request.body).toEqual({ reason: 'Checking a report' })
    expect(media.status()).toBe('loading')
    request.flush(new Blob(['x'], { type: 'image/png' }))
    await TestBed.inject(ApplicationRef).whenStable()

    expect(media.status()).toBe('ready')
    expect(media.src()).toBe('blob:http://localhost/asset-1')
  })

  it('should send an empty body when there is no reason', async () => {
    load({ assetId: 'asset-1', topicId: 'topic-1', reason: null })

    const request = await vi.waitFor(() => http.expectOne(MEDIA_URL))
    expect(request.request.body).toEqual({})
    request.flush(new Blob(['x']))
  })

  it('should report a failed read as unavailable', async () => {
    const { media } = load({ assetId: 'asset-1', topicId: 'topic-1', reason: null })

    ;(await vi.waitFor(() => http.expectOne(MEDIA_URL))).flush(null, {
      status: 404,
      statusText: 'Not Found',
    })
    await TestBed.inject(ApplicationRef).whenStable()

    expect(media.status()).toBe('unavailable')
    expect(media.src()).toBeNull()
  })
})
