import { useParams } from 'next/navigation'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type RequestOptions } from '@/shared/api'
import { socialApi } from '@/shared/api/social-api'
import {
  CHAT_HUB_STATUS,
  type ChatHubStatus,
  useChatHub,
} from '@/shared/api/social-chat'
import type { Conversation, Message } from '@/entities/conversation'
import { ChatScreen } from './chat-screen'

const AREA_HEIGHT = 600
const layout = { areaHeight: AREA_HEIGHT, rowHeight: 0 }
const ROW_HEIGHT = 60
const PAGE_SIZE = 50
const LIST_PAGE_SIZE = 20
const ME = 'olena'
const SEEN_AFTER_MS = 400

const hub = vi.hoisted(() => {
  const handlers = new Map<string, Set<(payload: unknown) => void>>()
  const listeners = new Set<() => void>()

  return {
    handlers,
    listeners,
    status: 'connected',
    invoke: vi.fn<(method: string, ...args: unknown[]) => Promise<unknown>>(),
    on: (event: string, handler: (payload: unknown) => void) => {
      const all = handlers.get(event) ?? new Set()
      handlers.set(event, all.add(handler))
      return () => all.delete(handler)
    },
    subscribeToStatus: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
})

vi.mock('next/navigation', () => ({ useParams: vi.fn() }))
vi.mock('@/shared/api/social-chat', () => ({
  CHAT_HUB_STATUS: {
    IDLE: 'idle',
    CONNECTING: 'connecting',
    CONNECTED: 'connected',
    DISCONNECTED: 'disconnected',
  },
  chatHub: {
    on: hub.on,
    invoke: hub.invoke,
    getStatus: () => hub.status,
    subscribeToStatus: hub.subscribeToStatus,
  },
  useChatHub: vi.fn(),
}))

type ServiceChat = {
  conversation: Conversation
  messages: Message[]
}

const service = {
  chats: new Map<string, ServiceChat>(),
  calls: [] as string[],
  fail: null as RegExp | null,
  delay: Promise.resolve(),
}

const notFound = () =>
  new ApiError(404, 'Not found', {
    statusCode: 404,
    message: 'Not found',
    error: 'NotFound',
    code: 'NOT_FOUND',
  })

const messageOf = (
  conversationId: string,
  seq: number,
  changes: Partial<Message> = {}
): Message => ({
  id: `${conversationId}-${seq}`,
  conversationId,
  seq,
  kind: 'TEXT',
  senderId: conversationId,
  clientMessageId: `client-${seq}`,
  body: `${conversationId} ${seq}`,
  createdAt: new Date(Date.UTC(2027, 0, 1, 10) + seq * 60_000).toISOString(),
  ...changes,
})

/** The ID of the chat is also the name of the partner. */
function addChat(
  name: string,
  messageCount: number,
  changes: Partial<Conversation> = {}
): ServiceChat {
  const messages = Array.from({ length: messageCount }, (_, index) =>
    messageOf(name, index + 1)
  )
  const lastMessage = messages.at(-1) ?? null
  const chat: ServiceChat = {
    messages,
    conversation: {
      id: name,
      kind: 'DIRECT',
      title: null,
      partner: {
        userId: name,
        displayName: name,
        avatarKey: null,
        about: null,
        nativeLanguages: ['en'],
        learningLanguage: 'uk',
        learningLevel: 'A2',
        interests: [],
      },
      lastMessage,
      updatedAt: lastMessage?.createdAt ?? '2027-01-01T09:00:00Z',
      unreadCount: 0,
      lastReadSeq: messageCount,
      partnerLastReadSeq: messageCount,
      ...changes,
    },
  }
  service.chats.set(name, chat)

  return chat
}

/** Saves a message like the service does, without an event. */
function save(name: string, changes: Partial<Message> = {}): Message {
  const chat = service.chats.get(name)
  if (!chat) throw new Error(`No chat ${name}`)

  const message = messageOf(name, chat.messages.length + 1, changes)
  chat.messages.push(message)
  chat.conversation = {
    ...chat.conversation,
    lastMessage: message,
    updatedAt: new Date(
      Date.UTC(2027, 0, 2) + message.seq * 1000
    ).toISOString(),
    unreadCount:
      chat.conversation.unreadCount + Number(message.senderId !== ME),
  }

  return message
}

function readMessages({ messages }: ServiceChat, params: URLSearchParams) {
  const afterSeq = params.get('afterSeq')
  const beforeSeq = params.get('beforeSeq')
  if (afterSeq !== null) {
    const newer = messages.filter(({ seq }) => seq > Number(afterSeq))

    return {
      items: newer.slice(0, PAGE_SIZE),
      hasMore: newer.length > PAGE_SIZE,
    }
  }
  const older = messages.filter(
    ({ seq }) => beforeSeq === null || seq < Number(beforeSeq)
  )

  return { items: older.slice(-PAGE_SIZE), hasMore: older.length > PAGE_SIZE }
}

function answer(path: string, options?: RequestOptions): unknown {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(options?.params ?? {})) {
    if (value !== undefined) params.set(name, String(value))
  }
  const call = `${path}?${params}`
  service.calls.push(call)
  if (service.fail?.test(call)) throw new TypeError('Failed to fetch')

  const [, , , id, messages] = path.split('/').map(decodeURIComponent)
  if (id) {
    const chat = service.chats.get(id)
    if (!chat) throw notFound()

    return messages ? readMessages(chat, params) : chat.conversation
  }

  const all = [...service.chats.values()]
    .map(({ conversation }) => conversation)
    .sort((one, other) => other.updatedAt.localeCompare(one.updatedAt))
  const start = Number(params.get('cursor') ?? 0)
  const end = start + LIST_PAGE_SIZE

  return {
    items: all.slice(start, end),
    nextCursor: end < all.length ? String(end) : null,
  }
}

const send = (event: string, payload: unknown) =>
  act(async () => {
    hub.handlers.get(event)?.forEach((handler) => handler(payload))
    await Promise.resolve()
  })

const pause = (ms: number) =>
  act(() => new Promise((resolve) => setTimeout(resolve, ms)))

const receive = (message: Message) => send('MessageCreated', message)

const getTranslateY = (element: HTMLElement) =>
  Number(/translateY\((.+)px\)/.exec(element.style.transform)?.[1] ?? 0)

const resizeCallbacks = new Set<() => void>()

class FakeResizeObserver implements ResizeObserver {
  private readonly notify: () => void

  constructor(callback: ResizeObserverCallback) {
    this.notify = () => callback([], this)
  }

  observe() {
    resizeCallbacks.add(this.notify)
  }

  unobserve() {
    // Elements leave the page together with the observer.
  }

  disconnect() {
    resizeCallbacks.delete(this.notify)
  }
}

function resizeArea(height: number) {
  layout.areaHeight = height
  resizeCallbacks.forEach((notify) => notify())
}

/** jsdom has no layout: the scroll area is 600 px high and every row is 60 px. */
function mockLayout() {
  layout.areaHeight = AREA_HEIGHT
  layout.rowHeight = ROW_HEIGHT
  resizeCallbacks.clear()
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  const isArea = (element: HTMLElement) =>
    element.getAttribute('role') === 'log'

  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return isArea(this) ? layout.areaHeight : layout.rowHeight
    }
  )
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(400)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(
    () => layout.areaHeight
  )
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
    function (this: Element) {
      const content = this.firstElementChild
      const height =
        content instanceof HTMLElement
          ? Number.parseFloat(content.style.height)
          : 0

      return Math.max(height || 0, layout.areaHeight)
    }
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const area = this.closest('[role="log"]')
      if (!(this instanceof HTMLElement) || !area || this === area) {
        return new DOMRect(0, 0, 400, layout.areaHeight)
      }

      return new DOMRect(
        0,
        getTranslateY(this) - area.scrollTop,
        400,
        layout.rowHeight
      )
    }
  )
  Element.prototype.scrollTo = function (
    this: Element,
    options?: ScrollToOptions | number
  ) {
    const top = typeof options === 'object' ? (options.top ?? 0) : 0
    this.scrollTop = Math.max(
      0,
      Math.min(top, this.scrollHeight - layout.areaHeight)
    )
    // Browsers also send the event after the call.
    queueMicrotask(() => this.dispatchEvent(new Event('scroll')))
  }
}

const getArea = () => screen.getByRole('log')

function touch(type: string, touches: number) {
  const event = new Event(type, { bubbles: true })
  Object.assign(event, { touches: Array.from({ length: touches }) })
  act(() => {
    getArea().dispatchEvent(event)
  })
}

async function scrollTo(top: number) {
  await act(async () => {
    getArea().dispatchEvent(new WheelEvent('wheel', { bubbles: true }))
    getArea().scrollTo({ top })
    await Promise.resolve()
  })
}

const getTop = (text: string) =>
  within(getArea())
    .getByText(text)
    .closest('[data-index]')
    ?.getBoundingClientRect().top

const getList = () => screen.getByRole('region', { name: 'Chats' })
const getChatLinks = () =>
  within(getList()).getAllByRole('link', { name: /\d/ })
const getChatLink = (name: string) =>
  within(getList()).getByRole('link', { name: new RegExp(`^${name}`) })

function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  act(() => {
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
  })
}

const markReadCalls = () =>
  hub.invoke.mock.calls.flatMap(([method, argument]) =>
    method === 'MarkRead' ? [argument] : []
  )

function renderScreen(conversationId?: string) {
  vi.mocked(useParams).mockReturnValue(conversationId ? { conversationId } : {})
  const queryClient = new QueryClient()
  const ui = (
    <QueryClientProvider client={queryClient}>
      <ChatScreen myUserId={ME} />
    </QueryClientProvider>
  )
  const view = render(ui)

  return {
    ...view,
    queryClient,
    openChat: (id?: string) => {
      vi.mocked(useParams).mockReturnValue(id ? { conversationId: id } : {})
      view.rerender(
        <QueryClientProvider client={queryClient}>
          <ChatScreen myUserId={ME} />
        </QueryClientProvider>
      )
    },
    setStatus: (status: ChatHubStatus) => {
      hub.status = status
      vi.mocked(useChatHub).mockReturnValue(status)
      view.rerender(
        <QueryClientProvider client={queryClient}>
          <ChatScreen myUserId={ME} />
        </QueryClientProvider>
      )
      act(() => hub.listeners.forEach((listener) => listener()))
    },
  }
}

beforeEach(() => {
  service.chats.clear()
  service.calls = []
  service.fail = null
  service.delay = Promise.resolve()
  hub.handlers.clear()
  hub.listeners.clear()
  hub.status = CHAT_HUB_STATUS.CONNECTED
  vi.mocked(useChatHub).mockReturnValue(CHAT_HUB_STATUS.CONNECTED)
  hub.invoke.mockReset()
  hub.invoke.mockImplementation((_method, argument) => {
    const { seq } = argument as { seq: number }

    return Promise.resolve({ lastReadSeq: seq, error: null })
  })
  vi.spyOn(socialApi, 'get').mockImplementation(async (path, options) => {
    const result = answer(path, options)
    await service.delay

    return result
  })
  mockLayout()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('ChatScreen list', () => {
  it('should show the preview, the author and the number of unread messages', async () => {
    addChat('Emma', 3, { unreadCount: 2, lastReadSeq: 1 })
    addChat('Marta', 0)
    addChat('Kenji', 1)
    save('Kenji', { senderId: ME, body: 'I love that album' })
    renderScreen()

    expect(
      await screen.findByRole('link', { name: /^Emma.*Emma 3.*2 unread$/ })
    ).toBeInTheDocument()
    expect(getChatLink('Kenji')).toHaveTextContent('You: I love that album')
    expect(getChatLink('Marta')).toHaveTextContent('No messages yet')
    expect(
      screen.getByText('Choose a chat to read its messages.')
    ).toBeInTheDocument()
  })

  it('should stop the number at 99+', async () => {
    addChat('Emma', 1, { unreadCount: 100 })
    renderScreen()

    expect(
      await screen.findByRole('link', { name: /99\+ unread$/ })
    ).toBeInTheDocument()
  })

  it('should move a chat with a new message to the top and count it once', async () => {
    addChat('Emma', 2)
    addChat('Marta', 1)
    renderScreen()
    await screen.findByRole('link', { name: /^Emma/ })

    const message = save('Marta')
    await receive({ ...message, createdAt: '2027-01-02T10:00:00Z' })
    await receive({ ...message, createdAt: '2027-01-02T10:00:00Z' })

    await waitFor(() =>
      expect(getChatLinks()[0]).toHaveTextContent(/Marta.*1 unread/)
    )
    expect(getChatLinks()).toHaveLength(2)
  })

  it('should add a chat that is on a page below', async () => {
    for (let index = 1; index <= 25; index += 1)
      addChat(`Person ${index}`, index)
    renderScreen()
    await screen.findByRole('link', { name: /^Person 25/ })
    expect(getChatLinks()).toHaveLength(20)

    await receive(save('Person 1'))

    await waitFor(() => expect(getChatLinks()[0]).toHaveTextContent('Person 1'))
    await userEvent.click(
      screen.getByRole('button', { name: 'Load more chats' })
    )
    await waitFor(() => expect(getChatLinks()).toHaveLength(25))
  })

  it('should ask the service to count after a gap between events', async () => {
    const chat = addChat('Emma', 2)
    renderScreen()
    await screen.findByRole('link', { name: /^Emma/ })

    save('Emma')
    save('Emma')
    await receive(chat.messages[3])

    expect(
      await screen.findByRole('link', { name: /2 unread$/ })
    ).toBeInTheDocument()
  })

  it.each([
    null,
    'text',
    { conversationId: 'Emma' },
    { ...messageOf('Emma', 3), seq: '3' },
    { ...messageOf('Emma', 3), body: { html: '<b>' } },
    { conversationId: 'Emma', userId: ME, seq: '2' },
  ])('should ignore a broken event: %o', async (payload) => {
    addChat('Emma', 2, { unreadCount: 1, lastReadSeq: 1 })
    renderScreen()
    await screen.findByRole('link', { name: /^Emma/ })

    await send('MessageCreated', payload)
    await send('ReadUpdated', payload)
    await receive(messageOf('Emma', 3))

    await waitFor(() =>
      expect(getChatLink('Emma')).toHaveTextContent(/Emma 3.*2 unread/)
    )
  })

  it('should add the chat of an accepted request', async () => {
    addChat('Emma', 1)
    renderScreen()
    await screen.findByRole('link', { name: /^Emma/ })

    const { conversation } = addChat('Marta', 1)
    await send('RequestAccepted', {
      id: 'request-1',
      box: 'OUTGOING',
      partner: conversation.partner,
      intro: 'Hello Marta!',
      sentAt: '2027-01-01T10:00:00Z',
      expiresAt: '2027-01-15T10:00:00Z',
      conversationId: 'Marta',
    })

    expect(
      await screen.findByRole('link', { name: /^Marta/ })
    ).toBeInTheDocument()
  })

  it('should offer to find a partner without chats', async () => {
    renderScreen()

    expect(
      await screen.findByRole('heading', { name: 'No chats yet' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Find a partner' })
    ).toHaveAttribute('href', '/partners')
  })

  it('should load the list again after a failure', async () => {
    addChat('Emma', 1)
    service.fail = /conversations\?/
    renderScreen()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t load your chats'
    )

    service.fail = null
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('link', { name: /^Emma/ })
    ).toBeInTheDocument()
  })

  it('should read everything again after every connection', async () => {
    addChat('Emma', 2)
    const { setStatus } = renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 2')

    setStatus(CHAT_HUB_STATUS.CONNECTING)
    expect(screen.queryByText(/connect/i)).not.toBeInTheDocument()
    save('Emma', { body: 'Missed' })
    setStatus(CHAT_HUB_STATUS.CONNECTED)

    expect(await within(getArea()).findByText('Missed')).toBeInTheDocument()
    await waitFor(() => expect(getChatLink('Emma')).toHaveTextContent('Missed'))
  })
})

describe('ChatScreen open chat', () => {
  it('should open a direct link of a chat that the list does not have', async () => {
    for (let index = 1; index <= 25; index += 1)
      addChat(`Person ${index}`, index + 1)
    renderScreen('Person 1')

    expect(
      await screen.findByRole('heading', { name: 'Person 1' })
    ).toBeInTheDocument()
    expect(await within(getArea()).findByText('Person 1 2')).toBeInTheDocument()
  })

  it('should not tell an unknown chat from a chat of other people', async () => {
    addChat('Emma', 1)
    renderScreen('unknown')

    expect(
      await screen.findByRole('heading', { name: 'This chat is not available' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('log')).not.toBeInTheDocument()
  })

  it('should open at the end and load older messages without a jump', async () => {
    addChat('Emma', 120)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 120')
    expect(within(getArea()).queryByText('Emma 75')).not.toBeInTheDocument()

    const { promise, resolve } = Promise.withResolvers<void>()
    service.delay = promise
    await scrollTo(300)
    const before = getTop('Emma 80')
    const { scrollTop } = getArea()
    resolve()
    await waitFor(() =>
      expect(getArea().scrollTop).toBeGreaterThan(scrollTop + 1000)
    )

    expect(service.calls.at(-1)).toContain('beforeSeq=71')
    expect(getTop('Emma 80')).toBe(before)
  })

  it('should keep only the messages around the screen on the page', async () => {
    addChat('Emma', 50)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 50')

    expect(within(getArea()).getAllByText(/^Emma \d+$/).length).toBeLessThan(30)
  })

  it('should offer to try again when older messages fail', async () => {
    addChat('Emma', 120)
    service.fail = /beforeSeq/
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 120')
    await scrollTo(0)

    expect(
      await screen.findByText('Couldn’t load older messages.')
    ).toBeInTheDocument()
    service.fail = null
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() =>
      expect(
        screen.queryByText('Couldn’t load older messages.')
      ).not.toBeInTheDocument()
    )
  })

  it('should open at the first unread message and load the rest', async () => {
    addChat('Emma', 200, { unreadCount: 100, lastReadSeq: 80 })
    renderScreen('Emma')

    expect(await screen.findByText('New messages')).toBeInTheDocument()
    await waitFor(() => expect(getTop('New messages')).toBeLessThan(ROW_HEIGHT))
    expect(getTop('New messages')).toBeGreaterThanOrEqual(0)
    await waitFor(() => expect(service.calls.join()).toContain('afterSeq=170'))
    expect(getTop('New messages')).toBeLessThan(ROW_HEIGHT)
  })

  it.each([1, 5])(
    'should stay at the new messages when %i unread need an older page to fill the screen',
    async (unreadCount) => {
      layout.rowHeight = 30
      addChat('Emma', 200, { unreadCount, lastReadSeq: 200 - unreadCount })
      renderScreen('Emma')
      await screen.findByText('New messages')
      await waitFor(() => expect(service.calls.join()).toContain('beforeSeq'))
      await pause(300)

      expect(getTop('New messages')).toBeGreaterThanOrEqual(0)
      expect(getTop('Emma 200')).toBeLessThan(AREA_HEIGHT)

      await receive(save('Emma'))
      expect(await within(getArea()).findByText('Emma 201')).toBeVisible()
      await waitFor(() => expect(getTop('Emma 201')).toBeLessThan(AREA_HEIGHT))
    }
  )

  it('should stay at the line when rows are lower than expected and older messages come', async () => {
    layout.rowHeight = 30
    addChat('Emma', 200, { unreadCount: 100, lastReadSeq: 100 })
    const { promise, resolve } = Promise.withResolvers<void>()
    renderScreen('Emma')
    await screen.findByText('New messages')
    service.delay = promise
    await pause(200)
    const before = getTop('New messages')
    resolve()
    await waitFor(() => expect(getArea().scrollTop).toBeGreaterThan(1000))
    await pause(200)

    expect(before).toBeLessThan(30)
    expect(getTop('New messages')).toBe(before)
  })

  it('should not go back to the line when a screen reader scrolls and older messages come', async () => {
    addChat('Emma', 200, { unreadCount: 100, lastReadSeq: 80 })
    renderScreen('Emma')
    await screen.findByText('New messages')
    await pause(200)

    const { promise, resolve } = Promise.withResolvers<void>()
    service.delay = promise
    act(() => getArea().scrollTo({ top: 300 }))
    await pause(100)
    const before = getTop('Emma 78')
    resolve()
    await waitFor(() => expect(getArea().scrollTop).toBeGreaterThan(2000))
    await pause(200)

    expect(getTop('Emma 78')).toBe(before)
  })

  it('should show events once and in the order of the service', async () => {
    const chat = addChat('Emma', 2)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 2')

    const third = save('Emma')
    const fourth = save('Emma')
    await receive(fourth)
    await receive(third)
    await receive(fourth)

    await within(getArea()).findByText('Emma 4')
    expect(
      within(getArea())
        .getAllByText(/^Emma \d+$/)
        .map(({ textContent }) => textContent)
    ).toEqual(chat.messages.map(({ body }) => body))
  })

  it('should read a message that got lost before the next event', async () => {
    addChat('Emma', 2)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 2')

    save('Emma')
    await receive(save('Emma'))

    expect(await within(getArea()).findByText('Emma 3')).toBeInTheDocument()
    expect(within(getArea()).getByText('Emma 4')).toBeInTheDocument()
  })

  it('should show a message that comes while the first page is on its way', async () => {
    addChat('Emma', 20)
    addChat('Marta', 20)
    const { openChat } = renderScreen('Marta')
    await within(await screen.findByRole('log')).findByText('Marta 20')

    const { promise, resolve } = Promise.withResolvers<void>()
    service.delay = promise
    openChat('Emma')
    await receive(save('Emma'))
    service.delay = Promise.resolve()
    resolve()

    expect(
      await within(await screen.findByRole('log')).findByText('Emma 21')
    ).toBeInTheDocument()
  })

  it('should show the line in a chat whose events were lost while another one was open', async () => {
    addChat('Emma', 3)
    addChat('Marta', 3)
    const { openChat, setStatus } = renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 3')
    openChat('Marta')
    await within(await screen.findByRole('log')).findByText('Marta 3')

    setStatus(CHAT_HUB_STATUS.DISCONNECTED)
    save('Emma')
    setStatus(CHAT_HUB_STATUS.CONNECTED)
    await waitFor(() =>
      expect(getChatLink('Emma')).toHaveTextContent('1 unread')
    )
    openChat('Emma')

    expect(await screen.findByText('New messages')).toBeInTheDocument()
  })

  it('should not take back the first scroll after opening', async () => {
    addChat('Emma', 50)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 50')
    const area = getArea()
    const moved = area.scrollTop - 100

    // The browser can scroll before the page hears about the wheel.
    area.scrollTop = moved
    act(() => {
      area.dispatchEvent(new WheelEvent('wheel', { bubbles: true }))
      area.dispatchEvent(new Event('scroll'))
    })
    await pause(100)

    expect(area.scrollTop).toBe(moved)
  })

  it('should not take back a scroll right after a new message', async () => {
    addChat('Emma', 50)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 50')
    await pause(200)

    await receive(save('Emma'))
    const moved = getArea().scrollTop - 100
    await scrollTo(moved)
    await pause(200)

    expect(getArea().scrollTop).toBe(moved)
  })

  it('should keep a focused link on the page while I scroll away', async () => {
    addChat('Emma', 50)
    save('Emma', { body: 'https://example.com/a' })
    renderScreen('Emma')
    const link = await screen.findByRole('button', {
      name: 'https://example.com/a',
    })
    act(() => link.focus())

    await scrollTo(500)

    expect(within(getArea()).queryByText('Emma 50')).not.toBeInTheDocument()
    expect(link).toHaveFocus()
  })

  it('should stay at the end when the area gets smaller', async () => {
    addChat('Emma', 50)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 50')
    const isAtEnd = () => {
      const { scrollHeight, clientHeight, scrollTop } = getArea()

      return scrollHeight - clientHeight - scrollTop === 0
    }
    await pause(200)
    expect(isAtEnd()).toBe(true)

    act(() => resizeArea(300))

    await waitFor(() => expect(isAtEnd()).toBe(true))
  })

  it('should hold older messages on an iPhone until the finger and the scroll stop', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone')
    addChat('Emma', 120)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 120')
    service.calls = []

    touch('touchstart', 1)
    await scrollTo(0)
    await pause(400)
    expect(service.calls.join()).toContain('beforeSeq=71')
    expect(getArea().scrollHeight).toBeLessThan(4000)
    expect(screen.getByText('Loading older messages…')).toBeInTheDocument()

    touch('touchend', 0)
    await waitFor(() => expect(getArea().scrollHeight).toBeGreaterThan(4000))
    await pause(400)
    expect(
      service.calls.filter((call) => call.includes('beforeSeq'))
    ).toHaveLength(1)
  })

  it('should not move the area under the finger on an iPhone', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone')
    addChat('Emma', 50)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 50')

    await pause(200)
    touch('touchstart', 1)
    await scrollTo(500)
    await pause(100)
    expect(getArea().scrollTop).toBe(500)

    touch('touchend', 0)
    await pause(400)
    expect(getArea().scrollTop).toBe(500)
  })

  it('should follow new messages at the end but not while I read older ones', async () => {
    addChat('Emma', 40)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 40')

    const atEnd = getArea().scrollTop
    await receive(save('Emma'))
    expect(await within(getArea()).findByText('Emma 41')).toBeInTheDocument()

    await waitFor(() => expect(getArea().scrollTop).toBeGreaterThan(atEnd))

    await scrollTo(600)
    const { scrollTop } = getArea()
    await receive(save('Emma'))
    await waitFor(() =>
      expect(getChatLink('Emma')).toHaveTextContent('1 unread')
    )
    expect(getArea().scrollTop).toBe(scrollTop)
    expect(scrollTop).toBeLessThan(1000)
  })

  it('should announce only new messages and keep the focus', async () => {
    addChat('Emma', 3)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 3')
    const link = getChatLink('Emma')
    link.focus()

    expect(screen.queryByText('Emma: Emma 3')).not.toBeInTheDocument()
    await receive(save('Emma', { body: 'Hello there' }))

    const news = await screen.findByText('Emma: Hello there')
    expect(news.closest('[aria-live="polite"]')).toBeInTheDocument()
    expect(getArea()).toHaveAttribute('aria-live', 'off')
    expect(link).toHaveFocus()
  })

  it('should only count many messages that come at once', async () => {
    addChat('Emma', 3)
    const { setStatus } = renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 3')
    setStatus(CHAT_HUB_STATUS.DISCONNECTED)
    for (let index = 0; index < 5; index += 1) save('Emma')
    setStatus(CHAT_HUB_STATUS.CONNECTED)

    expect(
      await screen.findByText('5 new messages from Emma')
    ).toBeInTheDocument()
  })

  it('should show text as it is written', async () => {
    addChat('Emma', 1)
    save('Emma', { body: '<img src=x onerror=alert(1)> <b>bold</b>' })
    renderScreen('Emma')

    expect(
      await within(await screen.findByRole('log')).findByText(
        '<img src=x onerror=alert(1)> <b>bold</b>'
      )
    ).toBeInTheDocument()
    expect(getArea().querySelector('img, b')).toBeNull()
  })

  it('should open a link only after a confirmation', async () => {
    addChat('Emma', 1)
    save('Emma', { body: 'See https://example.com/cafes' })
    renderScreen('Emma')
    const link = await screen.findByRole('button', {
      name: 'https://example.com/cafes',
    })

    await userEvent.click(link)
    const dialog = screen.getByRole('alertdialog', { name: 'Open this link?' })
    expect(dialog).toHaveTextContent('Open it only if you trust Emma.')
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    const open = within(dialog).getByRole('link', { name: 'Open link' })
    expect(open).toHaveAttribute('href', 'https://example.com/cafes')
    expect(open).toHaveAttribute('rel', 'noopener noreferrer')
    expect(open).toHaveAttribute('target', '_blank')

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' })
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(link).toHaveFocus()
  })

  it('should show a deleted account without a message field', async () => {
    addChat('Ghost', 0, { partner: null })
    save('Ghost', { body: null })
    renderScreen('Ghost')

    expect(
      await screen.findByRole('heading', { name: 'Deleted account' })
    ).toBeInTheDocument()
    expect(screen.getByText('This person left Dash Stack')).toBeInTheDocument()
    expect(
      await within(await screen.findByRole('log')).findByText(
        'This message was deleted.'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText('You can’t send messages in this chat.')
    ).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('should load the chat again after a failure', async () => {
    addChat('Emma', 1)
    service.fail = /messages/
    renderScreen('Emma')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t load this chat'
    )

    service.fail = null
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(
      await within(await screen.findByRole('log')).findByText('Emma 1')
    ).toBeInTheDocument()
  })
})

describe('ChatScreen read state', () => {
  it('should mark what is on the screen and clear the number', async () => {
    addChat('Emma', 5, { unreadCount: 2, lastReadSeq: 3 })
    renderScreen('Emma')

    await waitFor(() =>
      expect(markReadCalls()).toEqual([{ conversationId: 'Emma', seq: 5 }])
    )
    expect(getChatLink('Emma')).not.toHaveTextContent('unread')
    expect(screen.getByText('New messages')).toBeInTheDocument()
  })

  it('should not mark messages below the screen', async () => {
    addChat('Emma', 60, { unreadCount: 40, lastReadSeq: 20 })
    renderScreen('Emma')

    await waitFor(() => expect(markReadCalls()).not.toHaveLength(0))
    await waitFor(
      () => {
        const { seq } = markReadCalls().at(-1) as { seq: number }
        expect(seq).toBeGreaterThan(20)
        expect(seq).toBeLessThan(35)
        expect(getChatLink('Emma')).toHaveTextContent(`${60 - seq} unread`)
      },
      { timeout: 2000 }
    )
  })

  it('should mark nothing in a background tab and show the line after the return', async () => {
    addChat('Emma', 3)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 3')

    setVisibility('hidden')
    await receive(save('Emma'))
    expect(await screen.findByText('New messages')).toBeInTheDocument()
    expect(getChatLink('Emma')).toHaveTextContent('1 unread')
    expect(markReadCalls()).toHaveLength(0)

    setVisibility('visible')
    await waitFor(() =>
      expect(markReadCalls()).toEqual([{ conversationId: 'Emma', seq: 4 }])
    )
    expect(screen.getByText('New messages')).toBeInTheDocument()
  })

  it('should not move the messages of a background tab', async () => {
    addChat('Emma', 40)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 40')
    await waitFor(() => expect(getArea().scrollTop).toBeGreaterThan(1000))
    const { scrollTop } = getArea()

    setVisibility('hidden')
    await receive(save('Emma'))
    await waitFor(() =>
      expect(getChatLink('Emma')).toHaveTextContent('1 unread')
    )
    expect(getArea().scrollTop).toBe(scrollTop)

    setVisibility('visible')
    await waitFor(() => expect(getArea().scrollTop).toBeGreaterThan(scrollTop))
  })

  it('should send a lost mark again after the chat is read again', async () => {
    addChat('Emma', 3, { unreadCount: 1, lastReadSeq: 2 })
    hub.invoke.mockRejectedValueOnce(new Error('The connection was lost'))
    const { setStatus } = renderScreen('Emma')
    await waitFor(() => expect(markReadCalls()).toHaveLength(1))

    setStatus(CHAT_HUB_STATUS.DISCONNECTED)
    service.calls = []
    setStatus(CHAT_HUB_STATUS.CONNECTED)

    await waitFor(() => expect(markReadCalls()).toHaveLength(2), {
      timeout: 2000,
    })
    expect(service.calls).toContain('/v1/conversations/Emma?')
    expect(markReadCalls()[1]).toEqual({ conversationId: 'Emma', seq: 3 })
  })

  it('should not repeat a mark that the service has', async () => {
    const chat = addChat('Emma', 3, { unreadCount: 1, lastReadSeq: 2 })
    hub.invoke.mockImplementationOnce(() => {
      chat.conversation = {
        ...chat.conversation,
        unreadCount: 0,
        lastReadSeq: 3,
      }

      return Promise.reject(new Error('The answer was lost'))
    })
    const { setStatus } = renderScreen('Emma')
    await waitFor(() => expect(markReadCalls()).toHaveLength(1))

    setStatus(CHAT_HUB_STATUS.DISCONNECTED)
    setStatus(CHAT_HUB_STATUS.CONNECTED)
    await act(() => new Promise((resolve) => setTimeout(resolve, 1200)))

    expect(markReadCalls()).toHaveLength(1)
  })

  it('should send at most one mark a second and the last one at the end', async () => {
    addChat('Emma', 3, { unreadCount: 1, lastReadSeq: 2 })
    const { openChat } = renderScreen('Emma')
    await waitFor(() => expect(markReadCalls()).toHaveLength(1))

    await receive(save('Emma'))
    await receive(save('Emma'))
    await within(getArea()).findByText('Emma 5')
    await pause(SEEN_AFTER_MS + 100)
    expect(markReadCalls()).toHaveLength(1)

    openChat()
    expect(markReadCalls()).toEqual([
      { conversationId: 'Emma', seq: 3 },
      { conversationId: 'Emma', seq: 5 },
    ])
  })

  it('should not mark a chat that I only passed', async () => {
    addChat('Emma', 3, { unreadCount: 1, lastReadSeq: 2 })
    addChat('Marta', 3, { unreadCount: 1, lastReadSeq: 2 })
    const { openChat } = renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 3')
    await pause(100)

    openChat('Marta')
    await waitFor(() => expect(markReadCalls()).toHaveLength(1))
    await pause(SEEN_AFTER_MS)

    expect(markReadCalls()).toEqual([{ conversationId: 'Marta', seq: 3 }])
    expect(getChatLink('Emma')).toHaveTextContent('1 unread')
  })

  it('should not mark a message when I leave the tab at once', async () => {
    addChat('Emma', 3, { unreadCount: 1, lastReadSeq: 2 })
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 3')

    setVisibility('hidden')
    await pause(SEEN_AFTER_MS + 100)

    expect(markReadCalls()).toHaveLength(0)
  })

  it('should show no number while I watch messages come one after another', async () => {
    addChat('Emma', 3)
    renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 3')
    await pause(SEEN_AFTER_MS + 100)

    await receive(save('Emma'))
    await pause(SEEN_AFTER_MS - 150)
    await receive(save('Emma'))
    await waitFor(() => expect(markReadCalls()).not.toHaveLength(0))

    expect(markReadCalls()).toEqual([{ conversationId: 'Emma', seq: 4 }])
    expect(getChatLink('Emma')).not.toHaveTextContent('unread')
  })

  it('should count a message that came just before I left', async () => {
    addChat('Emma', 3)
    const { openChat } = renderScreen('Emma')
    await within(await screen.findByRole('log')).findByText('Emma 3')
    await receive(save('Emma'))
    await within(getArea()).findByText('Emma 4')

    openChat()

    await waitFor(() =>
      expect(getChatLink('Emma')).toHaveTextContent('1 unread')
    )
    expect(markReadCalls()).toHaveLength(0)
  })

  it('should put the line after the messages that I saw before I left the tab', async () => {
    addChat('Emma', 3, { unreadCount: 1, lastReadSeq: 2 })
    hub.invoke.mockReturnValue(new Promise(() => undefined))
    renderScreen('Emma')
    await waitFor(() => expect(markReadCalls()).toHaveLength(1))

    setVisibility('hidden')
    await waitFor(() =>
      expect(screen.queryByText('New messages')).not.toBeInTheDocument()
    )
    await receive(save('Emma'))

    const line = await screen.findByText('New messages')
    expect(
      line.compareDocumentPosition(within(getArea()).getByText('Emma 3'))
    ).toBe(Node.DOCUMENT_POSITION_PRECEDING)
  })

  it('should read the chat only once after a mark', async () => {
    addChat('Emma', 200, { unreadCount: 100, lastReadSeq: 20 })
    renderScreen()
    await screen.findByRole('link', { name: /99\+ unread$/ })
    service.calls = []

    const mark = { conversationId: 'Emma', userId: ME, seq: 30 }
    await send('ReadUpdated', mark)
    await send('ReadUpdated', mark)

    expect(service.calls).toEqual(['/v1/conversations/Emma?'])
  })

  it('should clear the number when I read the chat in another tab', async () => {
    addChat('Emma', 3, { unreadCount: 1, lastReadSeq: 2 })
    renderScreen()
    await screen.findByRole('link', { name: /1 unread$/ })

    await send('ReadUpdated', { conversationId: 'Emma', userId: ME, seq: 3 })

    await waitFor(() =>
      expect(getChatLink('Emma')).not.toHaveTextContent('unread')
    )
  })
})

describe('ChatScreen on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('innerWidth', 390)
  })

  afterEach(() => vi.unstubAllGlobals())

  it('should move the focus to the chat and back to its place in the list', async () => {
    addChat('Emma', 1)
    addChat('Marta', 2)
    const { openChat } = renderScreen()
    await screen.findByRole('link', { name: /^Emma/ })

    openChat('Emma')
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Emma' })).toHaveFocus()
    )
    expect(screen.getByRole('link', { name: 'Back to chats' })).toHaveAttribute(
      'href',
      '/chat'
    )

    openChat()
    await waitFor(() => expect(getChatLink('Emma')).toHaveFocus())
  })
})
