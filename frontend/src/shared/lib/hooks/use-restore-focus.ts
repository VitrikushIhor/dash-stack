'use client'

import { useRef } from 'react'

// Radix returns focus to a dialog trigger on close. Dialogs opened from a URL
// flag or a callback have no trigger, so remember what had focus when the
// dialog opened and return to it instead of dropping focus on <body>.
export function useRestoreFocus() {
  const returnTargetRef = useRef<HTMLElement | null>(null)

  const onOpenAutoFocus = () => {
    const active = document.activeElement
    returnTargetRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null
  }

  const onCloseAutoFocus = (event: Event) => {
    const target = returnTargetRef.current
    returnTargetRef.current = null
    if (!target?.isConnected) return
    event.preventDefault()
    target.focus()
  }

  return { onOpenAutoFocus, onCloseAutoFocus }
}
