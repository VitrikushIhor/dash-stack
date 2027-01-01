import { StrictMode } from 'react'
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/shared/config'
import {
  AUTH_SESSION_EVENT_KEY,
  AUTH_SESSION_EVENT_KIND,
  publishAuthSessionEvent,
} from '@/shared/lib/auth-session-events'
import { createChatHub } from './chat-hub'
import { CHAT_HUB_STATUS } from './chat-hub-status'
import { useChatHub } from './use-chat-hub'

type HubOptions = {
  skipNegotiation: boolean
  transport: number
  accessTokenFactory: () => Promise<string>
}

const signalr = vi.hoisted(() => {
  const WEB_SOCKETS = 1
  const state = {
    serverIsUp: true,
    opensAfterMs: 0,
    connections: [] as FakeConnection[],
  }

  class FakeConnection {
    isOpen = false
    token = ''
    private isStopping = false
    invoke = vi.fn(async (method: string, ...args: unknown[]) => [method, args])
    private readonly handlers = new Map<
      string,
      Set<(...args: unknown[]) => void>
    >()
    private closed: () => void = () => undefined

    constructor(
      readonly url: string,
      readonly options: HubOptions
    ) {}

    async start() {
      this.token = await this.options.accessTokenFactory()
      if (!state.serverIsUp) throw new Error('WebSocket failed to connect')
      if (state.opensAfterMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, state.opensAfterMs))
      }
      if (this.isStopping) throw new Error('The connection was stopped')
      this.isOpen = true
    }

    async stop() {
      this.isStopping = true
      this.drop()
    }

    drop() {
      if (!this.isOpen) return
      this.isOpen = false
      this.closed()
    }

    onclose(callback: () => void) {
      this.closed = callback
    }

    on(event: string, handler: (...args: unknown[]) => void) {
      const known = this.handlers.get(event) ?? new Set()
      this.handlers.set(event, known.add(handler))
    }

    off(event: string, handler: (...args: unknown[]) => void) {
      this.handlers.get(event)?.delete(handler)
    }

    receive(event: string, ...args: unknown[]) {
      this.handlers.get(event)?.forEach((handler) => handler(...args))
    }
  }

  class HubConnectionBuilder {
    private connection: FakeConnection | null = null

    withUrl(url: string, options: HubOptions) {
      this.connection = new FakeConnection(url, options)
      state.connections.push(this.connection)
      return this
    }

    configureLogging() {
      return this
    }

    build() {
      return this.connection
    }
  }

  return { WEB_SOCKETS, state, HubConnectionBuilder }
})

vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: signalr.HubConnectionBuilder,
  HttpTransportType: { WebSockets: signalr.WEB_SOCKETS },
  LogLevel: { None: 6 },
}))

const GRACE_MS = 1_000
const LONG_ENOUGH_MS = 60_000
const TOKEN_ENDPOINT = '/api/proxy/auth/service-token'

const { state } = signalr
const openConnections = () => state.connections.filter(({ isOpen }) => isOpen)
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

function latestConnection() {
  const connection = state.connections.at(-1)
  if (!connection) throw new Error('No connection was created')
  return connection
}

function mockTokens() {
  let count = 0
  return vi.mocked(fetch).mockImplementation(async () => {
    count += 1
    return Response.json({ token: `token-${count}` })
  })
}

describe('createChatHub', () => {
  beforeEach(async () => {
    await import('@microsoft/signalr')
    vi.useFakeTimers()
    vi.clearAllMocks()
    vi.spyOn(Math, 'random').mockReturnValue(1)
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = true
    state.connections.length = 0
    state.serverIsUp = true
    state.opensAfterMs = 0
    mockTokens()
  })

  afterEach(() => {
    publishAuthSessionEvent(AUTH_SESSION_EVENT_KIND.SIGNED_OUT)
    window.localStorage.clear()
    env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  describe('opening', () => {
    it('should do nothing before something needs the connection', async () => {
      const hub = createChatHub()
      await settle(LONG_ENOUGH_MS)

      expect(state.connections).toHaveLength(0)
      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.IDLE)
    })

    it('should not connect while chat is off', async () => {
      env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED = false
      createChatHub().acquire()
      await settle(LONG_ENOUGH_MS)

      expect(state.connections).toHaveLength(0)
      expect(fetch).not.toHaveBeenCalled()
    })

    it('should connect over WebSocket only with a token from the app proxy', async () => {
      const hub = createChatHub()
      hub.acquire()
      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.CONNECTING)
      await settle()

      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.CONNECTED)
      expect(latestConnection().options).toMatchObject({
        skipNegotiation: true,
        transport: signalr.WEB_SOCKETS,
      })
      expect(latestConnection().token).toBe('token-1')
      expect(fetch).toHaveBeenCalledWith(
        TOKEN_ENDPOINT,
        expect.objectContaining({ method: 'POST' })
      )
    })

    it('should share one connection between everything that needs it', async () => {
      const hub = createChatHub()
      hub.acquire()
      hub.acquire()
      await settle()

      expect(openConnections()).toHaveLength(1)
    })
  })

  describe('closing', () => {
    it('should close after the last user of the connection has gone', async () => {
      const hub = createChatHub()
      const releaseFirst = hub.acquire()
      const releaseSecond = hub.acquire()
      await settle()

      releaseFirst()
      releaseFirst()
      await settle(GRACE_MS)
      expect(openConnections()).toHaveLength(1)

      releaseSecond()
      await settle(GRACE_MS)
      expect(openConnections()).toHaveLength(0)
      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.IDLE)

      await settle(LONG_ENOUGH_MS)
      expect(state.connections).toHaveLength(1)
    })

    it('should keep the connection when the next page needs it at once', async () => {
      const hub = createChatHub()
      const release = hub.acquire()
      await settle()

      release()
      hub.acquire()
      await settle(GRACE_MS)

      expect(state.connections).toHaveLength(1)
      expect(openConnections()).toHaveLength(1)
    })

    it('should stop asking for a token when nothing needs it any more', async () => {
      vi.mocked(fetch).mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError'))
            )
          })
      )
      const release = createChatHub().acquire()
      await settle()
      release()
      await settle(LONG_ENOUGH_MS)

      expect(fetch).toHaveBeenCalledOnce()
      expect(openConnections()).toHaveLength(0)
    })
  })

  describe('reconnecting', () => {
    it('should come back with a new token after the token has expired', async () => {
      const hub = createChatHub()
      hub.acquire()
      await settle(LONG_ENOUGH_MS)

      latestConnection().drop()
      await settle()
      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.CONNECTING)
      await settle(1_000)

      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.CONNECTED)
      expect(openConnections()).toHaveLength(1)
      expect(latestConnection().token).toBe('token-2')
    })

    it('should wait longer after every failure and stay below the token limit', async () => {
      state.serverIsUp = false
      const hub = createChatHub()
      hub.acquire()
      await settle()
      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.DISCONNECTED)

      const attemptsAfter: number[] = []
      for (const seconds of [2, 4, 8, 16, 30, 30]) {
        await settle(seconds * 1_000)
        attemptsAfter.push(state.connections.length)
      }

      expect(attemptsAfter).toEqual([2, 3, 4, 5, 6, 7])
    })

    it('should keep growing the pauses when the connection drops at once', async () => {
      const hub = createChatHub()
      hub.acquire()
      await settle()
      latestConnection().drop()
      await settle(2_000)
      latestConnection().drop()
      await settle(2_000)
      expect(state.connections).toHaveLength(2)

      await settle(2_000)
      expect(state.connections).toHaveLength(3)
    })

    it('should try again when the token request fails', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(
        Response.json({ code: 'UPSTREAM_UNAVAILABLE' }, { status: 503 })
      )
      const hub = createChatHub()
      hub.acquire()
      await settle(2_000)

      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.CONNECTED)
    })
  })

  describe('sign-out', () => {
    it('should close at once when the person signs out in this tab', async () => {
      const hub = createChatHub()
      hub.acquire()
      await settle()

      publishAuthSessionEvent(AUTH_SESSION_EVENT_KIND.SIGNED_OUT)
      expect(openConnections()).toHaveLength(0)

      await settle(LONG_ENOUGH_MS)
      expect(state.connections).toHaveLength(1)
      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.IDLE)
    })

    it('should close at once when the person signs out in another tab', async () => {
      createChatHub().acquire()
      await settle()

      window.dispatchEvent(
        new StorageEvent('storage', {
          key: AUTH_SESSION_EVENT_KEY,
          newValue: JSON.stringify({
            id: '5a996e87-405a-454e-a7c0-c33528ec6d90',
            kind: AUTH_SESSION_EVENT_KIND.SIGNED_OUT,
          }),
        })
      )

      expect(openConnections()).toHaveLength(0)
    })

    it('should never open when the person signs out while the socket is opening', async () => {
      state.opensAfterMs = 5_000
      const hub = createChatHub()
      const statuses: string[] = []
      hub.subscribeToStatus(() => statuses.push(hub.getStatus()))
      hub.acquire()
      await settle(1_000)
      expect(state.connections).toHaveLength(1)

      publishAuthSessionEvent(AUTH_SESSION_EVENT_KIND.SIGNED_OUT)
      await settle(LONG_ENOUGH_MS)

      expect(openConnections()).toHaveLength(0)
      expect(state.connections).toHaveLength(1)
      expect(statuses).toEqual([
        CHAT_HUB_STATUS.CONNECTING,
        CHAT_HUB_STATUS.IDLE,
      ])
    })

    it('should connect again for the next person', async () => {
      const hub = createChatHub()
      const release = hub.acquire()
      await settle()
      publishAuthSessionEvent(AUTH_SESSION_EVENT_KIND.SIGNED_OUT)
      release()

      hub.acquire()
      await settle(GRACE_MS)

      expect(openConnections()).toHaveLength(1)
      expect(latestConnection().token).toBe('token-2')
    })

    it('should stop when core-api answers that the session has ended', async () => {
      window.history.replaceState(null, '', '/sign-in')
      vi.mocked(fetch).mockResolvedValue(
        Response.json({ code: 'UNAUTHORIZED' }, { status: 401 })
      )
      const hub = createChatHub()
      hub.acquire()
      await settle(LONG_ENOUGH_MS)

      expect(fetch).toHaveBeenCalledOnce()
      expect(hub.getStatus()).toBe(CHAT_HUB_STATUS.IDLE)
    })
  })

  describe('messages', () => {
    it('should deliver server events, also after a reconnect', async () => {
      const hub = createChatHub()
      const early = vi.fn()
      const late = vi.fn()
      hub.on('MessageCreated', early)
      hub.acquire()
      await settle(LONG_ENOUGH_MS)
      const stopListening = hub.on('MessageCreated', late)
      latestConnection().receive('MessageCreated', { seq: 1 })

      latestConnection().drop()
      await settle(1_000)
      latestConnection().receive('MessageCreated', { seq: 2 })
      stopListening()
      latestConnection().receive('MessageCreated', { seq: 3 })

      expect(early.mock.calls).toEqual([
        [{ seq: 1 }],
        [{ seq: 2 }],
        [{ seq: 3 }],
      ])
      expect(late.mock.calls).toEqual([[{ seq: 1 }], [{ seq: 2 }]])
    })

    it('should keep one of two subscriptions with the same handler', async () => {
      const hub = createChatHub()
      const handler = vi.fn()
      hub.on('MessageCreated', handler)
      hub.acquire()
      await settle()
      const stopSecond = hub.on('MessageCreated', handler)

      latestConnection().receive('MessageCreated', { seq: 1 })
      expect(handler).toHaveBeenCalledTimes(2)

      stopSecond()
      latestConnection().receive('MessageCreated', { seq: 2 })
      expect(handler).toHaveBeenCalledTimes(3)
    })

    it('should call a hub method and return its answer', async () => {
      const hub = createChatHub()
      hub.acquire()
      await settle()

      await expect(hub.invoke('Ping', 'hello')).resolves.toEqual([
        'Ping',
        ['hello'],
      ])
    })

    it('should reject a call without a connection', async () => {
      await expect(createChatHub().invoke('Ping', 'hello')).rejects.toThrow(
        'Chat is not connected'
      )
    })
  })

  describe('useChatHub', () => {
    function ConnectionStatus() {
      return <p>{useChatHub()}</p>
    }

    it('should open one connection under Strict Mode and close it on unmount', async () => {
      const { unmount } = render(
        <StrictMode>
          <ConnectionStatus />
        </StrictMode>
      )
      await act(() => settle(GRACE_MS))

      expect(screen.getByText(CHAT_HUB_STATUS.CONNECTED)).toBeInTheDocument()
      expect(state.connections).toHaveLength(1)

      unmount()
      await settle(GRACE_MS)
      expect(openConnections()).toHaveLength(0)
    })
  })
})
