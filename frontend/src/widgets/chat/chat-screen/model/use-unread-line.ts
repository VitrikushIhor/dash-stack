'use client'

import { useState } from 'react'
import type { Conversation } from '@/entities/conversation'

/**
 * Where the "New messages" line stands. It keeps its place while the person reads, although reading
 * moves the mark. When the tab goes to the background, the line moves to the mark of that moment, so
 * it shows what came in the meantime.
 */
export function useUnreadLine(
  { lastReadSeq, unreadCount }: Conversation,
  isTabVisible: boolean
): number | null {
  const [line, setLine] = useState(unreadCount > 0 ? lastReadSeq : null)
  const [wasVisible, setWasVisible] = useState(isTabVisible)

  if (wasVisible !== isTabVisible) {
    setWasVisible(isTabVisible)
    if (!isTabVisible) setLine(lastReadSeq)
  }

  return line
}
