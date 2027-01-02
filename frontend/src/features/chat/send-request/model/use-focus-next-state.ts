'use client'

import { useEffect, useRef } from 'react'

const NEXT_STATE_SELECTOR = 'a, [tabindex="-1"]'

/**
 * After sending, a text or a link takes the place of the button, and the focus would be lost. The
 * dialog gives the focus back in a timer, so this runs after it.
 */
export function useFocusNextState() {
  const placeRef = useRef<HTMLElement | null>(null)

  useEffect(
    () => () => {
      const place = placeRef.current
      if (!place) return

      setTimeout(() => {
        if (!place.isConnected || document.activeElement !== document.body)
          return
        place.querySelector<HTMLElement>(NEXT_STATE_SELECTOR)?.focus()
      })
    },
    []
  )

  const rememberPlace = (button: HTMLElement | null) => {
    if (button) placeRef.current = button.parentElement
  }

  return rememberPlace
}
