'use client'

import { useEffect, useRef } from 'react'
import { type ChatRequest } from '@/entities/chat-request'

type UseRemovedCardFocusOptions = {
  requests: readonly ChatRequest[]
  onFocusLost: () => void
}

/**
 * When a card leaves the list while the focus is inside it, the focus would be lost. The browser
 * sends no blur to React in that case, so the list still counts as focused. Put the result on it.
 */
export function useRemovedCardFocus({
  requests,
  onFocusLost,
}: UseRemovedCardFocusOptions) {
  const hasFocus = useRef(false)

  useEffect(() => {
    // A notice about the removed request can have the focus already.
    if (!hasFocus.current || document.activeElement !== document.body) return

    hasFocus.current = false
    onFocusLost()
  }, [requests, onFocusLost])

  return {
    onFocus: () => {
      hasFocus.current = true
    },
    onBlur: () => {
      hasFocus.current = false
    },
  }
}
