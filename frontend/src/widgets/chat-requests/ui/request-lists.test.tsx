import { useRouter } from 'next/navigation'
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
} from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  NuqsTestingAdapter,
  type OnUrlUpdateFunction,
} from 'nuqs/adapters/testing'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/shared/api'
import { type ErrorResponse, socialApi } from '@/shared/api/social-api'
import {
  CHAT_HUB_STATUS,
  type ChatHubStatus,
  useChatHub,
} from '@/shared/api/social-chat'
import type { ChatRequest } from '@/entities/chat-request'
import type { LanguageOption } from '@/entities/language-profile'
import { partnerKeys } from '@/entities/partner'
import { RequestLists } from './request-lists'

const hub = vi.hoisted(() => {
  const handlers = new Map<string, (payload: unknown) => void>()

  return {
    handlers,
    on: (event: string, handler: (payload: unknown) => void) => {
      handlers.set(event, handler)
      return () => handlers.delete(event)
    },
  }
})

vi.mock('next/navigation', () => ({ useRouter: vi.fn() }))
vi.mock('@/shared/api/social-chat', () => ({
  CHAT_HUB_STATUS: {
    IDLE: 'idle',
    CONNECTING: 'connecting',
    CONNECTED: 'connected',
    DISCONNECTED: 'disconnected',
  },
  chatHub: { on: hub.on },
  useChatHub: vi.fn(),
}))

const LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English' },
  { code: 'uk', name: 'Ukrainian' },
]

const get = vi.spyOn(socialApi, 'get')
const post = vi.spyOn(socialApi, 'post')
const push = vi.fn()
const refresh = vi.fn()
const onUrlUpdate = vi.fn<OnUrlUpdateFunction>()

const requestOf = (
  name: string,
  box: ChatRequest['box'] = 'INCOMING'
): ChatRequest => ({
  id: `request-${name}`,
  box,
  partner: {
    userId: `id-${name}`,
    displayName: name,
    avatarKey: null,
    about: null,
    nativeLanguages: ['en'],
    learningLanguage: 'uk',
    learningLevel: 'A1',
    interests: [],
  },
  intro: `Hello from ${name}`,
  sentAt: '2027-01-01T10:03:20Z',
  expiresAt: '2027-01-15T10:03:20Z',
})

/** What the service has now. */
const service = {
  incoming: [] as ChatRequest[],
  outgoing: [] as ChatRequest[],
}

const failure = (
  statusCode: number,
  code: string,
  problem: Partial<Omit<ErrorResponse, 'code'>> = {}
) =>
  new ApiError(statusCode, 'Failed', {
    statusCode,
    message: 'Failed',
    error: 'Failed',
    code,
    ...problem,
  })

const accepted = (name: string) => ({
  ...requestOf(name, 'OUTGOING'),
  conversationId: 'chat-1',
})

const closedAs = (state: ErrorResponse['state']) =>
  failure(409, 'NO_LONGER_ACTIVE', { state })

const answerFromService: typeof socialApi.get = async <T,>(
  _path: string,
  options?: Parameters<typeof socialApi.get>[1]
) => {
  const items =
    options?.params?.box === 'incoming' ? service.incoming : service.outgoing

  return {
    items: [...items],
    nextCursor: null,
    totalCount: items.length,
  } as T
}

const twoPages: typeof socialApi.get = async <T,>(
  _path: string,
  options?: Parameters<typeof socialApi.get>[1]
) => {
  const isNext = options?.params?.cursor === 'cursor-1'

  return {
    items: [requestOf(isNext ? 'Tomas' : 'Sam')],
    nextCursor: isNext ? null : 'cursor-1',
    totalCount: 2,
  } as T
}

function renderLists(searchParams = '', queryClient = new QueryClient()) {
  const ui = () => (
    <NuqsTestingAdapter
      hasMemory
      searchParams={searchParams}
      onUrlUpdate={onUrlUpdate}
    >
      <QueryClientProvider client={queryClient}>
        <RequestLists languages={LANGUAGES} />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  )
  const view = render(ui())

  return {
    ...view,
    setHubStatus: (status: ChatHubStatus) => {
      vi.mocked(useChatHub).mockReturnValue(status)
      view.rerender(ui())
    },
  }
}

const heading = (name: string) => screen.findByRole('heading', { name })
const tab = (name: string) => screen.findByRole('tab', { name })
const press = async (name: string) =>
  userEvent.click(await screen.findByRole('button', { name }))
const receive = (event: string, payload: unknown) =>
  act(async () => hub.handlers.get(event)?.(payload))

describe('RequestLists', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useRouter).mockReturnValue({
      push,
      refresh,
    } as unknown as ReturnType<typeof useRouter>)
    vi.mocked(useChatHub).mockReturnValue(CHAT_HUB_STATUS.CONNECTING)
    get.mockReset()
    get.mockImplementation(answerFromService)
    post.mockReset()
    post.mockResolvedValue(null)
    service.incoming = [requestOf('Sam'), requestOf('Nadia')]
    service.outgoing = [requestOf('James', 'OUTGOING')]
  })

  afterEach(() => {
    focusManager.setFocused(undefined)
    onlineManager.setOnline(true)
    vi.unstubAllEnvs()
  })

  describe('lists', () => {
    it('should show received requests with the numbers of both tabs', async () => {
      renderLists()

      expect(await heading('Sam')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Sam' })).toHaveAttribute(
        'href',
        '/partners/id-Sam'
      )
      expect(screen.getByText('Hello from Sam')).toBeInTheDocument()
      expect(
        screen.getAllByText(/Speaks English, learns Ukrainian/)[0]
      ).toHaveTextContent('Speaks English, learns Ukrainian A1')
      expect(await tab('Received (2)')).toHaveAttribute('aria-selected', 'true')
      expect(await tab('Sent (1)')).toBeInTheDocument()
    })

    it('should keep the tab in the URL', async () => {
      renderLists()

      await userEvent.click(await tab('Sent (1)'))

      expect(await heading('James')).toBeInTheDocument()
      expect(screen.queryByText('Hello from Sam')).not.toBeInTheDocument()
      expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe('?tab=sent')
    })

    it.each([
      ['', 'No requests yet'],
      ['?tab=sent', 'You have no open requests'],
    ])(
      'should lead to partner search from an empty list %s',
      async (url, title) => {
        service.incoming = []
        service.outgoing = []
        renderLists(url)

        expect(await heading(title)).toBeInTheDocument()
        expect(
          screen.getByRole('link', { name: 'Find a partner' })
        ).toHaveAttribute('href', '/partners')
      }
    )

    it('should offer to try again after a failure, also without a connection', async () => {
      onlineManager.setOnline(false)
      get.mockRejectedValue(new TypeError('Failed to fetch'))
      renderLists()

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Couldn’t load your requests'
      )
      get.mockImplementation(answerFromService)
      await press('Try again')

      expect(await heading('Sam')).toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus())
    })

    it('should start from the first page when the cursor is rejected', async () => {
      get.mockImplementation(twoPages)
      renderLists()
      const loadMore = await screen.findByRole('button', {
        name: 'Load more requests',
      })
      get.mockImplementation(answerFromService)
      get.mockRejectedValueOnce(
        failure(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'cursor', reason: 'NOT_SUPPORTED' }],
        })
      )

      await userEvent.click(loadMore)

      expect(await heading('Nadia')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus())
    })

    it('should load the next page and focus its first person', async () => {
      get.mockImplementation(twoPages)
      renderLists()

      await press('Load more requests')

      await waitFor(() =>
        expect(screen.getByRole('link', { name: 'Tomas' })).toHaveFocus()
      )
      expect(
        screen.queryByRole('button', { name: 'Load more requests' })
      ).not.toBeInTheDocument()
    })
  })

  describe('accept', () => {
    it('should open the chat', async () => {
      post.mockResolvedValue({ conversationId: 'chat-1' })
      renderLists()

      await press('Accept and chat with Sam')

      expect(post).toHaveBeenCalledExactlyOnceWith(
        '/v1/requests/request-Sam/accept'
      )
      await waitFor(() => expect(push).toHaveBeenCalledWith('/chat/chat-1'))
    })

    it('should send one answer for a double click', async () => {
      post.mockReturnValue(new Promise(() => undefined))
      renderLists()

      await userEvent.dblClick(
        await screen.findByRole('button', { name: 'Accept and chat with Sam' })
      )
      await press('Decline the request from Sam')

      expect(post).toHaveBeenCalledOnce()
    })

    it('should keep the request after a failure and try again', async () => {
      post.mockRejectedValueOnce(new TypeError('Failed to fetch'))
      post.mockResolvedValueOnce({ conversationId: 'chat-1' })
      renderLists()

      await press('Accept and chat with Sam')
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Couldn’t send your answer'
      )
      await press('Accept and chat with Sam')

      await waitFor(() => expect(push).toHaveBeenCalledWith('/chat/chat-1'))
    })
  })

  describe('signed out', () => {
    it.each([
      ['', 'Accept and chat with Sam', null],
      ['?tab=sent', 'Cancel request to James', 'Cancel request'],
    ])(
      'should not blame the connection %s',
      async (url, button, confirmation) => {
        post.mockRejectedValue(failure(401, 'UNAUTHORIZED'))
        renderLists(url)

        await press(button)
        if (confirmation) await press(confirmation)

        await waitFor(() => expect(post).toHaveBeenCalledOnce())
        await waitFor(() =>
          expect(
            screen.getByRole('button', { name: confirmation ?? button })
          ).toHaveAttribute('aria-busy', 'false')
        )
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      }
    )
  })

  describe('decline', () => {
    it('should take the request out at once and keep the focus on the list', async () => {
      renderLists()
      await heading('Sam')
      get.mockReturnValue(new Promise(() => undefined))

      await press('Decline the request from Sam')

      await waitFor(() =>
        expect(
          screen.queryByRole('heading', { name: 'Sam' })
        ).not.toBeInTheDocument()
      )
      expect(post).toHaveBeenCalledExactlyOnceWith(
        '/v1/requests/request-Sam/decline'
      )
      expect(await tab('Received (1)')).toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus())
    })
  })

  it('should not bring an answered request back with the next page', async () => {
    get.mockImplementation(twoPages)
    renderLists()
    const nextPage = Promise.withResolvers<unknown>()
    await screen.findByRole('button', { name: 'Load more requests' })
    get.mockReturnValueOnce(nextPage.promise as Promise<never>)
    await press('Load more requests')
    await press('Decline the request from Sam')
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Sam' })
      ).not.toBeInTheDocument()
    )
    get.mockReturnValue(new Promise(() => undefined))

    await act(async () =>
      nextPage.resolve({
        items: [requestOf('Tomas')],
        nextCursor: null,
        totalCount: 1,
      })
    )

    expect(await heading('Tomas')).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Sam' })
    ).not.toBeInTheDocument()
  })

  describe('cancel', () => {
    const openCancel = () => press('Cancel request to James')

    it('should ask first and show the date of the next request', async () => {
      vi.stubEnv('TZ', 'Europe/Kyiv')
      renderLists('?tab=sent')

      await openCancel()

      const dialog = await screen.findByRole('alertdialog', {
        name: 'Cancel the request to James?',
      })
      expect(dialog).toHaveAccessibleDescription(
        'James will no longer see it. You can write to James again from 31 January, 12:04.'
      )
      expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus()
      expect(post).not.toHaveBeenCalled()
    })

    it('should keep the request and return the focus', async () => {
      renderLists('?tab=sent')
      await openCancel()

      await press('Keep it')

      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Cancel request to James' })
        ).toHaveFocus()
      )
      expect(post).not.toHaveBeenCalled()
    })

    it('should cancel after the confirmation', async () => {
      renderLists('?tab=sent')
      await openCancel()
      service.outgoing = []

      await press('Cancel request')

      expect(await heading('You have no open requests')).toBeInTheDocument()
      expect(post).toHaveBeenCalledExactlyOnceWith(
        '/v1/requests/request-James/cancel'
      )
      expect(await tab('Sent (0)')).toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus())
    })

    it.each([
      ['cancelling', 'Cancel request'],
      ['a failure to load', 'Try again'],
      ['a closed request', 'Refresh the list'],
    ])(
      'should keep the focus on the tab that was opened by a click after %s',
      async (reason, button) => {
        if (reason === 'a failure to load') {
          get.mockRejectedValue(new TypeError('Failed to fetch'))
        }
        renderLists()
        await userEvent.click(await screen.findByRole('tab', { name: /^Sent/ }))
        get.mockImplementation(answerFromService)
        if (reason !== 'a failure to load') await openCancel()
        if (reason === 'a closed request') {
          post.mockRejectedValue(failure(404, 'NOT_FOUND'))
          await press('Cancel request')
        }

        await press(button)

        await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus())
        expect(screen.getByRole('tabpanel')).toHaveAccessibleName(/^Sent/)
      }
    )

    it('should stay open after a failure', async () => {
      post.mockRejectedValue(new TypeError('Failed to fetch'))
      renderLists('?tab=sent')
      await openCancel()

      await press('Cancel request')

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Couldn’t cancel the request'
      )
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    })

    it('should stay open when the other person accepts in the meantime', async () => {
      renderLists('?tab=sent')
      await openCancel()
      service.outgoing = []
      await receive('RequestAccepted', {
        ...requestOf('James', 'OUTGOING'),
        conversationId: 'chat-1',
      })
      post.mockRejectedValue(closedAs('ACCEPTED'))

      await press('Cancel request')

      expect(
        await screen.findByText('James accepted this request')
      ).toBeInTheDocument()
      expect(
        screen.getByRole('link', { name: 'Open James’s profile' })
      ).toHaveAttribute('href', '/partners/id-James')
    })
  })

  describe('answer that comes too late', () => {
    it.each([
      [
        'EXPIRED',
        'This request expired',
        'Requests stay open for 14 days. You can send your own request to Sam.',
      ],
      [
        'CANCELLED',
        'Sam cancelled this request',
        'It is no longer in your list.',
      ],
      [
        'DECLINED',
        'You have already declined this request',
        'It is no longer in your list.',
      ],
    ] as const)(
      'should explain %s and read the list again',
      async (state, title, text) => {
        post.mockRejectedValue(closedAs(state))
        renderLists()
        await heading('Sam')
        service.incoming = [requestOf('Nadia')]
        get.mockClear()

        await press('Accept and chat with Sam')

        const notice = (await screen.findByText(title)).closest(
          state === 'EXPIRED' ? '[role=alert]' : '[role=status]'
        )
        expect(notice).toHaveTextContent(text)
        await waitFor(() => expect(notice).toHaveFocus())
        expect(
          screen.queryByRole('heading', { name: 'Sam' })
        ).not.toBeInTheDocument()
        expect(await heading('Nadia')).toBeInTheDocument()
        expect(get).toHaveBeenCalled()
        expect(push).not.toHaveBeenCalled()
      }
    )

    it('should lead to the profile after an expired request', async () => {
      post.mockRejectedValue(closedAs('EXPIRED'))
      renderLists()

      await press('Accept and chat with Sam')

      expect(
        await screen.findByRole('link', { name: 'Open Sam’s profile' })
      ).toHaveAttribute('href', '/partners/id-Sam')
    })

    it('should close the notice with "Refresh the list"', async () => {
      post.mockRejectedValue(closedAs('CANCELLED'))
      renderLists()
      await press('Accept and chat with Sam')
      await screen.findByText('Sam cancelled this request')

      await press('Refresh the list')

      expect(
        screen.queryByText('Sam cancelled this request')
      ).not.toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus())
    })

    it('should explain a request that does not exist any more', async () => {
      post.mockRejectedValue(failure(404, 'NOT_FOUND'))
      renderLists()

      await press('Decline the request from Sam')

      expect(
        await screen.findByText('This request is not available any more')
      ).toBeInTheDocument()
    })
  })

  describe('changes of other people', () => {
    it('should show a new request and announce it', async () => {
      renderLists('?tab=sent')
      await tab('Received (2)')
      service.incoming = [requestOf('Tomas'), ...service.incoming]

      await receive('RequestReceived', requestOf('Tomas'))

      expect(await tab('Received (3)')).toBeInTheDocument()
      expect(screen.getByText('New request from Tomas.')).toBeInTheDocument()
    })

    it('should take an accepted request out and offer the chat', async () => {
      const success = vi.spyOn(toast, 'success')
      renderLists('?tab=sent')
      await heading('James')
      service.outgoing = []

      await receive('RequestAccepted', {
        ...requestOf('James', 'OUTGOING'),
        conversationId: 'chat-1',
      })

      expect(await heading('You have no open requests')).toBeInTheDocument()
      expect(success).toHaveBeenCalledWith('James accepted your request', {
        action: expect.objectContaining({ label: 'Open chat' }),
      })
    })

    it('should keep the focus on the page when the focused request is accepted', async () => {
      renderLists('?tab=sent')
      const button = await screen.findByRole('button', {
        name: 'Cancel request to James',
      })
      button.focus()
      service.outgoing = [requestOf('Lena', 'OUTGOING')]

      await receive('RequestAccepted', accepted('James'))

      expect(await heading('Lena')).toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus())
    })

    it('should not take the focus when it was not on the list', async () => {
      renderLists('?tab=sent')
      const button = await screen.findByRole('button', {
        name: 'Cancel request to James',
      })
      button.focus()
      button.blur()
      service.outgoing = []

      await receive('RequestAccepted', accepted('James'))

      await heading('You have no open requests')
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
      expect(document.body).toHaveFocus()
    })

    it('should leave the focus alone when another request is accepted', async () => {
      service.outgoing = [
        requestOf('James', 'OUTGOING'),
        requestOf('Lena', 'OUTGOING'),
      ]
      renderLists('?tab=sent')
      const button = await screen.findByRole('button', {
        name: 'Cancel request to Lena',
      })
      button.focus()
      service.outgoing = [requestOf('Lena', 'OUTGOING')]

      await receive('RequestAccepted', accepted('James'))

      await waitFor(() =>
        expect(
          screen.queryByRole('heading', { name: 'James' })
        ).not.toBeInTheDocument()
      )
      expect(button).toHaveFocus()
    })

    it('should keep the focus on the page after "Keep it" for an accepted request', async () => {
      renderLists('?tab=sent')
      await press('Cancel request to James')
      service.outgoing = []
      await receive('RequestAccepted', accepted('James'))
      await waitFor(() =>
        expect(
          screen.getByText('You have no open requests')
        ).toBeInTheDocument()
      )

      await press('Keep it')

      await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus())
    })

    it('should load the next page and then show the change that came meanwhile', async () => {
      get.mockImplementation(twoPages)
      renderLists()
      const loadMore = await screen.findByRole('button', {
        name: 'Load more requests',
      })
      const nextPage = Promise.withResolvers<unknown>()
      get.mockReturnValueOnce(nextPage.promise as Promise<never>)
      await userEvent.click(loadMore)
      get.mockClear()

      await receive('RequestReceived', requestOf('Olga'))
      expect(
        get.mock.calls.filter(([, o]) => o?.params?.box === 'incoming')
      ).toHaveLength(0)
      await act(async () =>
        nextPage.resolve({
          items: [requestOf('Tomas')],
          nextCursor: null,
          totalCount: 3,
        })
      )

      expect(await heading('Tomas')).toBeInTheDocument()
      await waitFor(() =>
        expect(
          get.mock.calls.filter(([, o]) => o?.params?.box === 'incoming')
        ).toHaveLength(2)
      )
    })

    it('should show a change whose reading gave way to the next page', async () => {
      get.mockImplementation(twoPages)
      renderLists()
      const loadMore = await screen.findByRole('button', {
        name: 'Load more requests',
      })
      get.mockReturnValue(new Promise(() => undefined))
      await receive('RequestReceived', requestOf('Olga'))
      get.mockImplementation(twoPages)
      get.mockClear()

      await userEvent.click(loadMore)

      expect(await heading('Tomas')).toBeInTheDocument()
      await waitFor(() =>
        expect(
          get.mock.calls.filter(
            ([, o]) =>
              o?.params?.box === 'incoming' && o.params.cursor !== 'cursor-1'
          )
        ).toHaveLength(1)
      )
    })

    it('should stop listening when the page closes', async () => {
      const { unmount } = renderLists()
      await heading('Sam')
      expect([...hub.handlers.keys()]).toEqual([
        'RequestReceived',
        'RequestAccepted',
      ])

      unmount()

      expect(hub.handlers.size).toBe(0)
    })

    it.each([
      ['RequestReceived', { id: 'request-1' }],
      ['RequestReceived', requestOf('James', 'OUTGOING')],
      [
        'RequestAccepted',
        { ...requestOf('Sam', 'INCOMING'), conversationId: 'chat-1' },
      ],
      ['RequestReceived', null],
      ['RequestAccepted', requestOf('James', 'OUTGOING')],
    ])('should ignore a wrong %s event', async (event, payload) => {
      renderLists()
      await heading('Sam')
      get.mockClear()

      await receive(event, payload)

      expect(get).not.toHaveBeenCalled()
    })

    it('should read the lists again after every connection', async () => {
      const { setHubStatus } = renderLists()
      await heading('Sam')

      service.incoming = [requestOf('Tomas')]
      setHubStatus(CHAT_HUB_STATUS.CONNECTED)
      expect(await heading('Tomas')).toBeInTheDocument()

      setHubStatus(CHAT_HUB_STATUS.CONNECTING)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Tomas' })).toBeInTheDocument()
      service.incoming = [requestOf('Nadia')]
      setHubStatus(CHAT_HUB_STATUS.CONNECTED)
      expect(await heading('Nadia')).toBeInTheDocument()
    })

    it('should read the lists again when I come back to the tab', async () => {
      renderLists()
      await heading('Sam')
      service.incoming = [requestOf('Nadia')]

      act(() => {
        focusManager.setFocused(false)
        focusManager.setFocused(true)
      })

      await waitFor(() =>
        expect(
          screen.queryByRole('heading', { name: 'Sam' })
        ).not.toBeInTheDocument()
      )
    })
  })

  describe('other pages', () => {
    const seedSearch = () => {
      const queryClient = new QueryClient()
      const key = partnerKeys.search({
        speakers: 'native',
        language: 'en',
        level: null,
        interest: null,
      })
      queryClient.setQueryData(key, { pages: [], pageParams: [] })

      return { queryClient, readSearch: () => queryClient.getQueryData(key) }
    }

    it('should forget the search and refresh the history after an answer', async () => {
      const { queryClient, readSearch } = seedSearch()
      const { unmount } = renderLists('', queryClient)

      await press('Decline the request from Sam')

      await waitFor(() => expect(readSearch()).toBeUndefined())
      expect(refresh).not.toHaveBeenCalled()
      unmount()
      expect(refresh).toHaveBeenCalledOnce()
    })

    it('should forget the search also after accepting', async () => {
      post.mockResolvedValue({ conversationId: 'chat-1' })
      const { queryClient, readSearch } = seedSearch()
      const { unmount } = renderLists('', queryClient)

      await press('Accept and chat with Sam')
      await waitFor(() => expect(push).toHaveBeenCalled())

      expect(readSearch()).toBeUndefined()
      unmount()
      expect(refresh).toHaveBeenCalledOnce()
    })

    it('should keep the search when nothing has changed', async () => {
      const { queryClient, readSearch } = seedSearch()
      const { unmount } = renderLists('', queryClient)
      await heading('Sam')

      unmount()

      expect(readSearch()).toBeDefined()
      expect(refresh).not.toHaveBeenCalled()
    })
  })
})
