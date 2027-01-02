'use client'

import { useEffect, useRef } from 'react'
import { useIsMobile } from '@/shared/lib'

/**
 * On a phone the list and the chat are separate screens, and the pressed link disappears with its
 * screen. The focus goes to the name of the opened chat, and on the way back to its place in the
 * list. On a wide screen both stay, so the focus does not move.
 */
export function useScreenFocus(conversationId: string | null) {
  const isMobile = useIsMobile()
  const screenRef = useRef<HTMLDivElement>(null)
  const previousId = useRef(conversationId)

  useEffect(() => {
    const closedId = previousId.current
    if (closedId === conversationId) return

    previousId.current = conversationId
    if (!isMobile) return

    const screen = screenRef.current
    const target = conversationId
      ? screen?.querySelector<HTMLElement>('[data-chat-title]')
      : [
          ...(screen?.querySelectorAll<HTMLElement>('[data-chat-link]') ?? []),
        ].find(({ dataset }) => dataset.chatLink === closedId)
    target?.focus()
  }, [conversationId, isMobile])

  return screenRef
}
