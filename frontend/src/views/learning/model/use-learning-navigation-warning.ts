'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import type { RequestLearningConfirmation } from './use-learning-confirmation'

export function useLearningNavigationWarning(
  active: boolean,
  message: string,
  requestConfirmation: RequestLearningConfirmation
) {
  const router = useRouter()
  useEffect(() => {
    if (!active) return
    let navigating = false
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (navigating) return
      event.preventDefault()
      event.returnValue = ''
    }
    const beforeLink = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest('a[href]')
      if (
        !(link instanceof HTMLAnchorElement) ||
        (link.target && link.target !== '_self') ||
        link.hasAttribute('download')
      )
        return
      const destination = new URL(link.href, window.location.href)
      if (
        destination.origin === window.location.origin &&
        destination.pathname === window.location.pathname &&
        destination.search === window.location.search
      )
        return
      event.preventDefault()
      event.stopImmediatePropagation()
      requestConfirmation({
        action: 'leave',
        title: 'Leave this page?',
        description: message,
        onConfirm: () => {
          if (destination.origin === window.location.origin) {
            router.push(
              `${destination.pathname}${destination.search}${destination.hash}`
            )
          } else {
            navigating = true
            window.location.assign(destination.href)
          }
        },
      })
    }
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('click', beforeLink, true)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      window.removeEventListener('click', beforeLink, true)
    }
  }, [active, requestConfirmation, message, router])
}
