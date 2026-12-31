'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { chatHub } from './chat-hub'
import { CHAT_HUB_STATUS, type ChatHubStatus } from './chat-hub-status'

const getServerStatus = (): ChatHubStatus => CHAT_HUB_STATUS.IDLE

/** Keeps the hub connection open while the component is on the page. */
export function useChatHub(): ChatHubStatus {
  useEffect(() => chatHub.acquire(), [])

  return useSyncExternalStore(
    chatHub.subscribeToStatus,
    chatHub.getStatus,
    getServerStatus
  )
}
