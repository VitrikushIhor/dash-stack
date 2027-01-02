'use client'

import { useEffect, useRef, useState } from 'react'

const OPEN_PANEL_SELECTOR = '[role="tabpanel"][data-state="active"]'

/**
 * Moves the focus to the open tab panel when the pressed button leaves the page. It waits for the
 * render that removes the button, and for the timer with which a closing dialog returns the focus.
 */
export function usePanelFocus() {
  const tabsRef = useRef<HTMLDivElement>(null)
  const [moves, setMoves] = useState(0)

  useEffect(() => {
    if (moves === 0) return

    const timer = setTimeout(() =>
      tabsRef.current
        ?.querySelector<HTMLElement>(OPEN_PANEL_SELECTOR)
        ?.focus({ preventScroll: true })
    )
    return () => clearTimeout(timer)
  }, [moves])

  const focusPanel = () => setMoves((count) => count + 1)

  return { tabsRef, focusPanel }
}
