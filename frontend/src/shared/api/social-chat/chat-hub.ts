import type { HubConnection } from '@microsoft/signalr'
import { env } from '@/shared/config'
import {
  AUTH_SESSION_EVENT_KIND,
  subscribeToAuthSessionEvents,
} from '@/shared/lib/auth-session-events'
import { CHAT_HUB_STATUS, type ChatHubStatus } from './chat-hub-status'
import { keepConnected } from './keep-connected'

type HubEventHandler = (...args: unknown[]) => void

type HubSubscription = { event: string; handler: HubEventHandler }

type ChatHub = {
  /** Keeps the connection open until the returned function is called. */
  acquire: () => () => void
  getStatus: () => ChatHubStatus
  subscribeToStatus: (listener: () => void) => () => void
  /** Listens to a server event, also after a reconnect. Returns the way to stop. */
  on: (event: string, handler: HubEventHandler) => () => void
  /** Calls a hub method. Rejects at once when the connection is not open. */
  invoke: (method: string, ...args: unknown[]) => Promise<unknown>
}

// Moving between two pages that both need the connection must not close it.
const RELEASE_GRACE_MS = 1_000

export function createChatHub(): ChatHub {
  let consumers = 0
  let graceTimer: ReturnType<typeof setTimeout> | undefined
  let closeSession: (() => void) | null = null
  let connection: HubConnection | null = null
  let status: ChatHubStatus = CHAT_HUB_STATUS.IDLE
  const statusListeners = new Set<() => void>()
  const subscriptions = new Set<HubSubscription>()

  function setStatus(next: ChatHubStatus): void {
    if (status === next) return
    status = next
    statusListeners.forEach((listener) => listener())
  }

  function openSession(): void {
    const controller = new AbortController()
    const { signal } = controller

    const close = () => {
      if (signal.aborted) return
      controller.abort()
      unsubscribe()
      connection = null
      closeSession = null
      setStatus(CHAT_HUB_STATUS.IDLE)
    }
    const unsubscribe = subscribeToAuthSessionEvents((kind) => {
      if (kind === AUTH_SESSION_EVENT_KIND.SIGNED_OUT) close()
    })
    closeSession = close

    void keepConnected(signal, {
      onConnection: (next) => {
        if (signal.aborted) return
        connection = next
        subscriptions.forEach(({ event, handler }) => next?.on(event, handler))
      },
      onStatus: (next) => {
        if (!signal.aborted) setStatus(next)
      },
      onSignedOut: close,
    })
  }

  function release(): void {
    consumers -= 1
    if (consumers > 0) return
    graceTimer = setTimeout(() => closeSession?.(), RELEASE_GRACE_MS)
  }

  return {
    acquire: () => {
      if (!env.NEXT_PUBLIC_SOCIAL_CHAT_ENABLED) return () => undefined

      clearTimeout(graceTimer)
      consumers += 1
      if (!closeSession) openSession()

      let released = false
      return () => {
        if (released) return
        released = true
        release()
      }
    },
    getStatus: () => status,
    subscribeToStatus: (listener) => {
      statusListeners.add(listener)
      return () => statusListeners.delete(listener)
    },
    on: (event, handler) => {
      // SignalR ignores a second registration of the same function, so each one gets its own.
      const deliver: HubEventHandler = (...args) => handler(...args)
      const subscription = { event, handler: deliver }
      subscriptions.add(subscription)
      connection?.on(event, deliver)
      return () => {
        subscriptions.delete(subscription)
        connection?.off(event, deliver)
      }
    },
    invoke: (method, ...args) =>
      connection
        ? connection.invoke<unknown>(method, ...args)
        : Promise.reject(new Error('Chat is not connected')),
  }
}

/** The only hub connection of this browser tab. */
export const chatHub = createChatHub()
