import { inject } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { signalStore } from '@ngrx/signals'
import { Subject, type Observable } from 'rxjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, ERROR_CODES, GraphqlClient } from '../api'
import { withMutation } from './with-mutation'

type Variables = { reason: string }
type Data = { receiptId: string }
type Receipt = { id: string }

const BlockDocument = { toString: () => 'mutation Block { receiptId }' } as Parameters<
  GraphqlClient['request']
>[0]

const BlockStore = signalStore(
  withMutation('block', () => {
    const client = inject(GraphqlClient)
    return {
      run: (values: Variables, key: string) =>
        client.request(BlockDocument, { reason: `${values.reason}|${key}` }) as Observable<Data>,
      onSuccess: (data: Data): Receipt => ({ id: data.receiptId }),
    }
  })
)

describe('withMutation', () => {
  let responses: Subject<Data>[]
  let request: ReturnType<typeof vi.fn>

  function keysSent(): string[] {
    return request.mock.calls.map((call) => (call[1] as Variables).reason.split('|')[1])
  }

  beforeEach(() => {
    responses = []
    request = vi.fn(() => {
      const subject = new Subject<Data>()
      responses.push(subject)
      return subject
    })
    TestBed.configureTestingModule({
      providers: [{ provide: GraphqlClient, useValue: { request } }, BlockStore],
    })
  })

  it('should start idle', () => {
    const store = TestBed.inject(BlockStore)
    expect(store.status()).toBe('idle')
    expect(store.receipt()).toBeNull()
    expect(store.error()).toBeNull()
  })

  it('should store the receipt on success', () => {
    const store = TestBed.inject(BlockStore)
    store.block({ reason: 'spam wave' })
    expect(store.status()).toBe('pending')
    expect(store.isPending()).toBe(true)

    responses[0].next({ receiptId: 'r-1' })
    responses[0].complete()

    expect(store.status()).toBe('success')
    expect(store.receipt()).toEqual({ id: 'r-1' })
  })

  it('should fire once when called twice while in flight', () => {
    const store = TestBed.inject(BlockStore)
    store.block({ reason: 'spam wave' })
    store.block({ reason: 'spam wave' })
    store.block({ reason: 'another reason' })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('should keep the error and reuse the key on retry', () => {
    const store = TestBed.inject(BlockStore)
    store.block({ reason: 'spam wave' })
    responses[0].error(new ApiError('down', { code: ERROR_CODES.NETWORK_ERROR }))

    expect(store.status()).toBe('error')
    expect(store.isError()).toBe(true)
    expect(store.error()?.code).toBe(ERROR_CODES.NETWORK_ERROR)

    store.retry()
    expect(store.status()).toBe('pending')
    expect(store.error()).toBeNull()
    expect(keysSent()[1]).toBe(keysSent()[0])
  })

  it('should reuse the key when the same values are submitted again after an error', () => {
    const store = TestBed.inject(BlockStore)
    store.block({ reason: 'spam wave' })
    responses[0].error(new ApiError('down'))
    store.block({ reason: 'spam wave' })
    expect(keysSent()[1]).toBe(keysSent()[0])
  })

  it('should use a new key when a submitted value changes', () => {
    const store = TestBed.inject(BlockStore)
    store.block({ reason: 'spam wave' })
    responses[0].error(new ApiError('down'))
    store.block({ reason: 'spam wave, edited' })
    expect(keysSent()[1]).not.toBe(keysSent()[0])
  })

  it('should use a new key after a success', () => {
    const store = TestBed.inject(BlockStore)
    store.block({ reason: 'spam wave' })
    responses[0].next({ receiptId: 'r-1' })
    responses[0].complete()
    store.block({ reason: 'spam wave' })
    expect(keysSent()[1]).not.toBe(keysSent()[0])
  })

  it('should map a non-ApiError failure to an ApiError', () => {
    const store = TestBed.inject(BlockStore)
    store.block({ reason: 'spam wave' })
    responses[0].error(new Error('boom'))
    expect(store.error()).toBeInstanceOf(ApiError)
    expect(store.error()?.message).toBe('boom')
  })

  it('should do nothing on retry before any submit', () => {
    const store = TestBed.inject(BlockStore)
    store.retry()
    expect(request).not.toHaveBeenCalled()
  })
})
