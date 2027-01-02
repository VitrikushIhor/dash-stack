import { useRouter } from 'next/navigation'
import {
  HydrationBoundary,
  QueryClient,
  QueryClientProvider,
  dehydrate,
  onlineManager,
} from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  NuqsTestingAdapter,
  type OnUrlUpdateFunction,
} from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type ApiFieldError } from '@/shared/api'
import { socialApi } from '@/shared/api/social-api'
import type { LanguageOption } from '@/entities/language-profile'
import { type Partner, partnerKeys } from '@/entities/partner'
import { PartnerSearch } from './partner-search'

vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))

const LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'German' },
  { code: 'uk', name: 'Ukrainian' },
]

const get = vi.spyOn(socialApi, 'get')
const post = vi.spyOn(socialApi, 'post')
const refresh = vi.fn()
const onUrlUpdate = vi.fn<OnUrlUpdateFunction>()

function person(name: string): Partner {
  return {
    profile: {
      userId: `id-${name}`,
      displayName: name,
      avatarKey: null,
      about: null,
      nativeLanguages: ['en'],
      learningLanguage: 'uk',
      learningLevel: 'A2',
      interests: [],
    },
    activity: 'TODAY',
    isMutualMatch: false,
    request: null,
    conversationId: null,
    nextRequestAt: null,
  }
}

const page = (names: string[], nextCursor: string | null = null) => ({
  items: names.map(person),
  nextCursor,
})

function failure(
  statusCode: number,
  code: string,
  {
    errors,
    retryAfter = null,
  }: { errors?: ApiFieldError[]; retryAfter?: number | null } = {}
) {
  return new ApiError(
    statusCode,
    'Failed',
    { statusCode, message: 'Failed', error: 'Failed', code, errors },
    retryAfter
  )
}

const lastParams = () => get.mock.lastCall?.[1]?.params
const lastUrl = () => onUrlUpdate.mock.lastCall?.[0].queryString
const loadMore = () => screen.findByRole('button', { name: 'Load more people' })
const results = () => screen.getByRole('region', { name: 'Results' })

const FIRST_SEARCH = partnerKeys.search({
  speakers: 'native',
  language: 'en',
  level: null,
  interest: null,
})
const SIX_MINUTES_MS = 6 * 60_000

function renderSearch(
  searchParams = '',
  serverPage?: ReturnType<typeof page>,
  queryClient = new QueryClient()
) {
  const serverClient = new QueryClient()
  if (serverPage) {
    serverClient.setQueryData(FIRST_SEARCH, {
      pages: [serverPage],
      pageParams: [null],
    })
  }

  return render(
    <NuqsTestingAdapter
      hasMemory
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
    >
      <QueryClientProvider client={queryClient}>
        <HydrationBoundary state={dehydrate(serverClient)}>
          <PartnerSearch learningLanguage='en' languages={LANGUAGES} />
        </HydrationBoundary>
      </QueryClientProvider>
    </NuqsTestingAdapter>
  )
}

async function choose(field: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: field }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

describe('PartnerSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useRouter).mockReturnValue({ refresh } as unknown as ReturnType<
      typeof useRouter
    >)
    Element.prototype.scrollIntoView = vi.fn()
    Element.prototype.hasPointerCapture = vi.fn()
    get.mockReset()
    get.mockResolvedValue(page(['Emma', 'James']))
  })

  afterEach(() => {
    vi.useRealTimers()
    onlineManager.setOnline(true)
  })

  describe('first page', () => {
    it('should show the page of the server without a request', async () => {
      renderSearch('', page(['Emma']))

      expect(screen.getByRole('link', { name: 'Emma' })).toHaveAttribute(
        'href',
        '/partners/id-Emma'
      )
      act(() => {
        window.dispatchEvent(new Event('visibilitychange'))
      })
      await act(() => Promise.resolve())
      expect(get).not.toHaveBeenCalled()
    })

    it('should show the new page of the server instead of old pages', async () => {
      const queryClient = new QueryClient()
      queryClient.setQueryData(
        FIRST_SEARCH,
        {
          pages: [page(['Old'], 'next'), page(['Older'])],
          pageParams: [null, 'next'],
        },
        { updatedAt: Date.now() - SIX_MINUTES_MS }
      )

      renderSearch('', page(['Emma']), queryClient)

      expect(
        await screen.findByRole('link', { name: 'Emma' })
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('link', { name: 'Old' })
      ).not.toBeInTheDocument()
      expect(get).not.toHaveBeenCalled()
    })

    it('should search by itself when the server could not', async () => {
      renderSearch()

      expect(
        screen.getByRole('list', { name: 'Loading partners' })
      ).toHaveAttribute('aria-busy', 'true')
      expect(
        await screen.findByRole('link', { name: 'Emma' })
      ).toBeInTheDocument()
      expect(get).toHaveBeenCalledOnce()
      expect(screen.getByRole('status')).toHaveTextContent(
        '2 people shown. You have seen everyone who matches.'
      )
    })
  })

  describe('filters', () => {
    it('should start with native speakers of the language I learn', async () => {
      renderSearch()

      await screen.findByRole('link', { name: 'Emma' })
      expect(
        screen.getByRole('button', { name: 'Native speakers', pressed: true })
      ).toBeInTheDocument()
      expect(
        screen.getByRole('combobox', { name: 'Language' })
      ).toHaveTextContent('English')
      expect(
        screen.getByRole('combobox', { name: 'Their level' })
      ).toBeDisabled()
      expect(lastParams()).toMatchObject({ speakers: 'native', language: 'en' })
    })

    it('should search with the chosen filters and keep them in the URL', async () => {
      renderSearch()

      await userEvent.click(screen.getByRole('button', { name: 'All' }))
      await choose('Their level', 'B1, intermediate')
      await choose('Interest', 'Books')
      await choose('Language', 'German')

      expect(lastUrl()).toBe(
        '?speakers=all&level=B1&interest=BOOKS&language=de'
      )
      expect(onUrlUpdate.mock.lastCall?.[0].options).toMatchObject({
        history: 'push',
        shallow: true,
      })
      await waitFor(() =>
        expect(lastParams()).toEqual({
          speakers: 'all',
          language: 'de',
          level: 'B1',
          interest: 'BOOKS',
          cursor: undefined,
        })
      )
    })

    it('should clear the level for native speakers', async () => {
      renderSearch('?speakers=all&level=B1')

      await userEvent.click(
        screen.getByRole('button', { name: 'Native speakers' })
      )

      expect(lastUrl()).toBe('')
      await waitFor(() =>
        expect(lastParams()).toMatchObject({
          speakers: 'native',
          level: undefined,
        })
      )
    })

    it('should not bring back a level that the URL had for native speakers', async () => {
      renderSearch('?level=B1')

      await userEvent.click(screen.getByRole('button', { name: 'All' }))

      expect(lastUrl()).toBe('?speakers=all')
    })

    it('should change nothing when the chosen filter is pressed again', async () => {
      renderSearch('?speakers=all&level=B1')

      await userEvent.click(screen.getByRole('button', { name: 'All' }))

      expect(onUrlUpdate).not.toHaveBeenCalled()
    })

    it('should remove a filter with its first item', async () => {
      renderSearch('?interest=BOOKS')

      await choose('Interest', 'Any interest')

      expect(lastUrl()).toBe('')
    })
  })

  describe('nobody matches', () => {
    it('should show everyone but keep the language', async () => {
      get.mockResolvedValueOnce(page([]))
      renderSearch('?language=de&interest=BOOKS')

      await userEvent.click(
        await screen.findByRole('button', { name: 'Show all' })
      )

      expect(lastUrl()).toBe('?language=de&speakers=all')
      expect(results()).toHaveFocus()
      expect(
        await screen.findByRole('link', { name: 'Emma' })
      ).toBeInTheDocument()
    })

    it('should not offer everyone when everyone is shown already', async () => {
      get.mockResolvedValue(page([]))
      renderSearch('?speakers=all')

      expect(
        await screen.findByRole('heading', {
          name: 'No one matches these filters',
        })
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Show all' })
      ).not.toBeInTheDocument()
    })
  })

  describe('failure', () => {
    it('should keep the filters and search again on request', async () => {
      get.mockRejectedValueOnce(failure(502, 'UPSTREAM_UNAVAILABLE'))
      renderSearch('?speakers=all&level=B1')

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Couldn’t load partners'
      )
      expect(get).toHaveBeenCalledOnce()
      expect(
        screen.getByRole('combobox', { name: 'Their level' })
      ).toHaveTextContent('B1')
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

      expect(results()).toHaveFocus()
      expect(
        await screen.findByRole('link', { name: 'Emma' })
      ).toBeInTheDocument()
      expect(lastParams()).toMatchObject({ speakers: 'all', level: 'B1' })
    })

    it('should say so at once without a connection', async () => {
      onlineManager.setOnline(false)
      get.mockRejectedValue(new TypeError('Failed to fetch'))
      renderSearch()

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Couldn’t load partners'
      )
    })

    it('should lead to the form when I have no profile any more', async () => {
      get.mockRejectedValue(failure(404, 'PROFILE_REQUIRED'))
      renderSearch()

      expect(
        await screen.findByRole('link', { name: 'Fill in my profile' })
      ).toHaveAttribute('href', '/partners/profile')
    })
  })

  describe('sending a request', () => {
    const SENT = {
      id: 'request-1',
      box: 'OUTGOING',
      sentAt: '2027-01-01T12:00:00Z',
      expiresAt: '2027-01-15T12:00:00Z',
    }

    async function sendTo(name: string) {
      post.mockResolvedValueOnce({ ...SENT, intro: '', partner: null })
      await userEvent.click(
        screen.getByRole('button', { name: `Send a request to ${name}` })
      )
      await userEvent.type(
        screen.getByLabelText('Introduce yourself'),
        'Hi! Let us talk about films.'
      )
      await userEvent.click(
        screen.getByRole('button', { name: 'Send request' })
      )
    }

    it('should show the new state, keep the loaded pages and search nothing', async () => {
      get.mockResolvedValueOnce(page(['James']))
      renderSearch('', page(['Emma'], 'cursor-1'))
      await userEvent.click(await loadMore())
      await screen.findByRole('link', { name: 'James' })

      await sendTo('James')

      const sent = await screen.findByText('Request sent')
      await waitFor(() => expect(sent).toHaveFocus())
      expect(
        screen.queryByRole('button', { name: 'Send a request to James' })
      ).not.toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Send a request to Emma' })
      ).toBeInTheDocument()
      expect(get).toHaveBeenCalledOnce()
      expect(refresh).not.toHaveBeenCalled()
    })

    it('should keep the new state when the next page was already on its way', async () => {
      const nextPage = Promise.withResolvers<ReturnType<typeof page>>()
      get.mockReturnValueOnce(nextPage.promise)
      renderSearch('', page(['Emma'], 'cursor-1'))
      await userEvent.click(await loadMore())
      await sendTo('Emma')
      await screen.findByText('Request sent')

      await act(async () => nextPage.resolve(page(['James'])))

      expect(
        await screen.findByRole('link', { name: 'James' })
      ).toBeInTheDocument()
      expect(screen.getByText('Request sent')).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Send a request to Emma' })
      ).not.toBeInTheDocument()
    })

    it('should keep the new state when a limited search goes on', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      get.mockRejectedValueOnce(
        failure(429, 'RATE_LIMITED', { retryAfter: 30 })
      )
      get.mockResolvedValueOnce(page(['James']))
      renderSearch('', page(['Emma'], 'cursor-1'))
      await userEvent.click(await loadMore())
      await sendTo('Emma')
      await screen.findByText('Request sent')

      await act(() => vi.advanceTimersByTimeAsync(31_000))

      expect(
        await screen.findByRole('link', { name: 'James' })
      ).toBeInTheDocument()
      expect(screen.getByText('Request sent')).toBeInTheDocument()
    })

    it('should show the new state after going back to an old page', async () => {
      const queryClient = new QueryClient()
      const oldPage = page(['Emma'])
      const { unmount } = renderSearch('', oldPage, queryClient)
      await sendTo('Emma')
      await screen.findByText('Request sent')

      unmount()
      expect(refresh).toHaveBeenCalledOnce()
      renderSearch('', undefined, queryClient)

      expect(screen.getByText('Request sent')).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Send a request to Emma' })
      ).not.toBeInTheDocument()
    })

    it('should not refresh the pages in the history without a change', () => {
      renderSearch('', page(['Emma'])).unmount()

      expect(refresh).not.toHaveBeenCalled()
    })
  })

  describe('limit of searches', () => {
    it('should search again after the time of the service, not earlier', async () => {
      vi.useFakeTimers()
      get.mockRejectedValueOnce(
        failure(429, 'RATE_LIMITED', { retryAfter: 20 })
      )
      renderSearch()
      await act(() => vi.advanceTimersByTimeAsync(0))

      expect(screen.getByRole('status')).toHaveTextContent(
        'You are searching very fast. Wait 20 seconds, then we load the next results.'
      )
      await act(() => vi.advanceTimersByTimeAsync(19_000))
      expect(get).toHaveBeenCalledOnce()

      await act(() => vi.advanceTimersByTimeAsync(1_010))
      expect(get).toHaveBeenCalledTimes(2)
      expect(screen.getByRole('link', { name: 'Emma' })).toBeInTheDocument()
    })

    it('should never search in a tight loop', async () => {
      vi.useFakeTimers()
      get.mockRejectedValue(failure(429, 'RATE_LIMITED', { retryAfter: 0 }))
      renderSearch()

      await act(() => vi.advanceTimersByTimeAsync(60_000))

      expect(get.mock.calls.length).toBeLessThanOrEqual(6)
    })

    it('should stop waiting for filters that are not chosen any more', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      get.mockRejectedValueOnce(
        failure(429, 'RATE_LIMITED', { retryAfter: 20 })
      )
      renderSearch()
      await act(() => vi.advanceTimersByTimeAsync(0))

      await userEvent.click(screen.getByRole('button', { name: 'All' }))
      await act(() => vi.advanceTimersByTimeAsync(60_000))

      expect(get).toHaveBeenCalledTimes(2)
      expect(lastParams()).toMatchObject({ speakers: 'all' })
    })
  })

  describe('next page', () => {
    it('should add only new people and focus the first of them', async () => {
      get.mockResolvedValueOnce(page(['James', 'Priya', 'Tom']))
      renderSearch('', page(['Emma', 'James'], 'cursor-1'))

      await userEvent.click(await loadMore())

      await waitFor(() =>
        expect(screen.getByRole('link', { name: 'Priya' })).toHaveFocus()
      )
      expect(lastParams()).toMatchObject({ cursor: 'cursor-1' })
      expect(
        within(results())
          .getAllByRole('heading')
          .map(({ textContent }) => textContent)
      ).toEqual(['Emma', 'James', 'Priya', 'Tom'])
      expect(
        screen.getByText('You have seen everyone who matches.')
      ).toBeInTheDocument()
    })

    it('should keep the focus where the person has moved it', async () => {
      let answer: (value: ReturnType<typeof page>) => void = () => undefined
      get.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve
        })
      )
      renderSearch('', page(['Emma'], 'cursor-1'))

      await userEvent.click(await loadMore())
      screen.getByRole('link', { name: 'Emma' }).focus()
      act(() => answer(page(['Priya'])))

      await screen.findByRole('link', { name: 'Priya' })
      expect(screen.getByRole('link', { name: 'Emma' })).toHaveFocus()
    })

    it('should load one page for a double click', async () => {
      get.mockReturnValueOnce(new Promise(() => undefined))
      renderSearch('', page(['Emma'], 'cursor-1'))

      await userEvent.dblClick(await loadMore())

      expect(get).toHaveBeenCalledOnce()
      expect(screen.getByRole('button', { name: 'Loading…' })).toHaveFocus()
    })

    it('should keep the people on a failure and try the same page again', async () => {
      get.mockRejectedValueOnce(failure(502, 'UPSTREAM_UNAVAILABLE'))
      renderSearch('', page(['Emma'], 'cursor-1'))

      await userEvent.click(await loadMore())

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Couldn’t load more people'
      )
      expect(screen.getByRole('link', { name: 'Emma' })).toBeInTheDocument()
      const retry = screen.getByRole('button', { name: 'Try again' })
      expect(retry).toHaveFocus()
      await userEvent.click(retry)

      expect(
        await screen.findByRole('link', { name: 'James' })
      ).toBeInTheDocument()
      expect(lastParams()).toMatchObject({ cursor: 'cursor-1' })
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('should start from the first page when the cursor is rejected', async () => {
      get.mockRejectedValueOnce(
        failure(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'cursor', reason: 'NOT_SUPPORTED' }],
        })
      )
      renderSearch('', page(['Old Emma'], 'cursor-1'))

      await userEvent.click(await loadMore())

      expect(
        await screen.findByRole('link', { name: 'James' })
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('link', { name: 'Old Emma' })
      ).not.toBeInTheDocument()
      expect(get).toHaveBeenCalledTimes(2)
      expect(lastParams()).toMatchObject({ cursor: undefined })
      expect(results()).toHaveFocus()
    })
  })
})
