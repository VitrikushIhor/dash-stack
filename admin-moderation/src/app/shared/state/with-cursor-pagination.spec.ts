import { inject } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { signalStore } from '@ngrx/signals'
import { Subject, type Observable } from 'rxjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, ERROR_CODES, GraphqlClient } from '../api'
import type { CursorPage } from './with-cursor-pagination'
import { withCursorPagination } from './with-cursor-pagination'
import { withRequestStatus } from './with-request-status'

type Variables = { first: number; after: string | null }
type Entry = { id: string }

const PreviewDocument = { toString: () => 'query Preview { items }' } as Parameters<
  GraphqlClient['request']
>[0]

const PreviewStore = signalStore(
  withRequestStatus(),
  withCursorPagination<Entry>(() => {
    const client = inject(GraphqlClient)
    return {
      pageSize: 2,
      load: ({ cursor, pageSize }) =>
        client.request(PreviewDocument, {
          first: pageSize,
          after: cursor,
        } satisfies Variables) as Observable<CursorPage<Entry>>,
    }
  })
)

function page(ids: string[], hasNextPage: boolean, revision: string): CursorPage<Entry> {
  return {
    items: ids.map((id) => ({ id })),
    hasNextPage,
    endCursor: ids.at(-1) ?? null,
    scopeRevision: revision,
  }
}

describe('withCursorPagination', () => {
  let responses: Subject<CursorPage<Entry>>[]
  let request: ReturnType<typeof vi.fn>

  function respond(index: number, value: CursorPage<Entry>): void {
    responses[index].next(value)
    responses[index].complete()
  }

  beforeEach(() => {
    responses = []
    request = vi.fn(() => {
      const subject = new Subject<CursorPage<Entry>>()
      responses.push(subject)
      return subject
    })
    TestBed.configureTestingModule({
      providers: [{ provide: GraphqlClient, useValue: { request } }, PreviewStore],
    })
  })

  it('should load the first page with the page size and no cursor', () => {
    const store = TestBed.inject(PreviewStore)
    store.loadMore()
    expect(request).toHaveBeenCalledWith(PreviewDocument, { first: 2, after: null })
    expect(store.isPending()).toBe(true)

    respond(0, page(['a', 'b'], true, 'rev-1'))

    expect(store.items()).toEqual([{ id: 'a' }, { id: 'b' }])
    expect(store.hasNextPage()).toBe(true)
    expect(store.endCursor()).toBe('b')
    expect(store.scopeRevision()).toBe('rev-1')
    expect(store.status()).toBe('success')
  })

  it('should append the next page with the end cursor', () => {
    const store = TestBed.inject(PreviewStore)
    store.loadMore()
    respond(0, page(['a', 'b'], true, 'rev-1'))
    store.loadMore()
    expect(request).toHaveBeenLastCalledWith(PreviewDocument, { first: 2, after: 'b' })
    respond(1, page(['c'], false, 'rev-1'))

    expect(store.items().map((entry) => entry.id)).toEqual(['a', 'b', 'c'])
    expect(store.hasNextPage()).toBe(false)
    expect(store.itemCount()).toBe(3)
  })

  it('should not load more while pending or after the last page', () => {
    const store = TestBed.inject(PreviewStore)
    store.loadMore()
    store.loadMore()
    expect(request).toHaveBeenCalledTimes(1)
    respond(0, page(['a'], false, 'rev-1'))
    store.loadMore()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('should stop appending and flag lineageChanged when scopeRevision changes', () => {
    const store = TestBed.inject(PreviewStore)
    store.loadMore()
    respond(0, page(['a', 'b'], true, 'rev-1'))
    store.loadMore()
    respond(1, page(['c'], false, 'rev-2'))

    expect(store.lineageChanged()).toBe(true)
    expect(store.items().map((entry) => entry.id)).toEqual(['a', 'b'])
    expect(store.scopeRevision()).toBe('rev-1')

    store.loadMore()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('should start over on reset and clear lineageChanged', () => {
    const store = TestBed.inject(PreviewStore)
    store.loadMore()
    respond(0, page(['a', 'b'], true, 'rev-1'))
    store.loadMore()
    respond(1, page(['c'], false, 'rev-2'))

    store.reset()
    expect(store.lineageChanged()).toBe(false)
    expect(store.items()).toEqual([])
    expect(request).toHaveBeenLastCalledWith(PreviewDocument, { first: 2, after: null })
    respond(2, page(['x'], false, 'rev-2'))

    expect(store.items()).toEqual([{ id: 'x' }])
    expect(store.scopeRevision()).toBe('rev-2')
  })

  it('should drop an in-flight page when reset is called', () => {
    const store = TestBed.inject(PreviewStore)
    store.loadMore()
    store.reset()
    respond(0, page(['stale'], false, 'rev-0'))
    respond(1, page(['fresh'], false, 'rev-1'))
    expect(store.items()).toEqual([{ id: 'fresh' }])
  })

  it('should keep loaded items and allow a retry after an error', () => {
    const store = TestBed.inject(PreviewStore)
    store.loadMore()
    respond(0, page(['a', 'b'], true, 'rev-1'))
    store.loadMore()
    responses[1].error(new ApiError('down', { code: ERROR_CODES.NETWORK_ERROR }))

    expect(store.isError()).toBe(true)
    expect(store.error()?.code).toBe(ERROR_CODES.NETWORK_ERROR)
    expect(store.items()).toHaveLength(2)

    store.loadMore()
    expect(request).toHaveBeenLastCalledWith(PreviewDocument, { first: 2, after: 'b' })
  })
})
