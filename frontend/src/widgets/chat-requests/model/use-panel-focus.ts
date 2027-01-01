'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Moves the focus to the open tab panel when the pressed button leaves the page. It waits for the
 * render that removes the button, and for the timer with which a closing dialog returns the focus.
 */
export function usePanelFocus() {
  const panelRef = useRef<HTMLDivElement>(null)
  const [moves, setMoves] = useState(0)

  useEffect(() => {
    if (moves === 0) return

    const timer = setTimeout(() =>
      panelRef.current?.focus({ preventScroll: true })
    )
    return () => clearTimeout(timer)
  }, [moves])

  const focusPanel = () => setMoves((count) => count + 1)

  return { panelRef, focusPanel }
}
