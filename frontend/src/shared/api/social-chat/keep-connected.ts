import type { HubConnection } from '@microsoft/signalr'
import { ApiError } from '../http/api-error'
import { CHAT_HUB_STATUS, type ChatHubStatus } from './chat-hub-status'
import { createHubConnection } from './create-hub-connection'
import { pause, reconnectDelay } from './reconnect-delay'
import { requestHubToken } from './request-hub-token'

type ConnectionObserver = {
  /** Gets every new connection before it starts, and `null` when it has ended. */
  onConnection: (connection: HubConnection | null) => void
  onStatus: (status: ChatHubStatus) => void
  /** core-api answered that the person is signed out. */
  onSignedOut: () => void
}

// A connection that drops sooner counts as a failure, so the pauses keep growing.
const STABLE_CONNECTION_MS = 10_000

async function requestTokenOrSignOut(
  signal: AbortSignal,
  observer: ConnectionObserver
): Promise<string> {
  try {
    return await requestHubToken(signal)
  } catch (error) {
    if (error instanceof ApiError && error.isUnauthorized) {
      observer.onSignedOut()
    }
    throw error
  }
}

/** Opens one connection and waits for its end. Returns how long it was open. */
async function connectOnce(
  signal: AbortSignal,
  observer: ConnectionObserver
): Promise<number> {
  const connection = await createHubConnection(() =>
    requestTokenOrSignOut(signal, observer)
  )
  if (signal.aborted) return 0

  const ended = new Promise<void>((resolve) => {
    connection.onclose(() => resolve())
  })
  const stop = () => {
    connection.stop().catch(() => undefined)
  }
  signal.addEventListener('abort', stop, { once: true })
  observer.onConnection(connection)

  try {
    await connection.start()
    const openedAt = Date.now()
    observer.onStatus(CHAT_HUB_STATUS.CONNECTED)
    await ended
    return Date.now() - openedAt
  } finally {
    signal.removeEventListener('abort', stop)
    observer.onConnection(null)
  }
}

/**
 * Keeps one connection open until the signal is aborted. The server closes it when the
 * token expires, so every attempt asks for a new token. A rejected socket has no reason in
 * a browser, so every failure is handled the same way: wait and try again.
 */
export async function keepConnected(
  signal: AbortSignal,
  observer: ConnectionObserver
): Promise<void> {
  let failures = 0
  observer.onStatus(CHAT_HUB_STATUS.CONNECTING)

  while (!signal.aborted) {
    const openFor = await connectOnce(signal, observer).catch(() => 0)
    if (signal.aborted) return

    failures = openFor >= STABLE_CONNECTION_MS ? 0 : failures + 1
    observer.onStatus(
      failures === 0 ? CHAT_HUB_STATUS.CONNECTING : CHAT_HUB_STATUS.DISCONNECTED
    )
    await pause(reconnectDelay(failures), signal)
  }
}
