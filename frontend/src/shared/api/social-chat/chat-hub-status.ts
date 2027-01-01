export const CHAT_HUB_STATUS = {
  /** Nothing on the page needs the connection, or the person is signed out. */
  IDLE: 'idle',
  /** The first attempt, or the first one after a drop. Not a problem to show. */
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  /** An attempt failed. New attempts continue. */
  DISCONNECTED: 'disconnected',
} as const

export type ChatHubStatus =
  (typeof CHAT_HUB_STATUS)[keyof typeof CHAT_HUB_STATUS]
