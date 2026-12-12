'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import type { RequestLearningConfirmation } from './use-learning-confirmation'

const guardStateKey = '__learningNavigationGuard'

function isHistoryState(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function useLearningNavigationWarning(
  active: boolean,
  message: string,
  requestConfirmation: RequestLearningConfirmation
) {
  const router = useRouter()
  const context = useRef({ active, message, requestConfirmation, router })
  const guard = useRef<{ id: string; url: string } | null>(null)
  const restoringGuard = useRef(false)
  const pendingHistoryPrompt = useRef(false)
  const allowNextPopState = useRef(false)
  const skipNextPopState = useRef(false)

  useEffect(() => {
    context.current = { active, message, requestConfirmation, router }
  }, [active, message, requestConfirmation, router])

  useEffect(() => {
    if (!active || guard.current) return
    const currentUrl = window.location.href
    const currentState: unknown = window.history.state
    if (
      isHistoryState(currentState) &&
      typeof currentState[guardStateKey] === 'string'
    ) {
      guard.current = { id: currentState[guardStateKey], url: currentUrl }
      return
    }
    const id = crypto.randomUUID()
    guard.current = { id, url: currentUrl }
    window.history.pushState(
      {
        ...(isHistoryState(currentState) ? currentState : {}),
        [guardStateKey]: id,
      },
      '',
      currentUrl
    )
  }, [active])

  useEffect(() => {
    let navigating = false
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (navigating || !context.current.active) return
      event.preventDefault()
      event.returnValue = ''
    }
    const beforeLink = (event: MouseEvent) => {
      const activeContext = context.current
      if (
        !activeContext.active ||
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
      activeContext.requestConfirmation({
        action: 'leave',
        title: 'Leave this page?',
        description: activeContext.message,
        onConfirm: () => {
          if (destination.origin === window.location.origin) {
            activeContext.router.push(
              `${destination.pathname}${destination.search}${destination.hash}`
            )
          } else {
            navigating = true
            window.location.assign(destination.href)
          }
        },
      })
    }
    const beforeHistoryTraversal = (event: PopStateEvent) => {
      if (allowNextPopState.current) {
        allowNextPopState.current = false
        return
      }
      if (skipNextPopState.current) {
        skipNextPopState.current = false
        return
      }
      if (restoringGuard.current) {
        restoringGuard.current = false
        event.stopImmediatePropagation()
        if (pendingHistoryPrompt.current) {
          pendingHistoryPrompt.current = false
          const restoredContext = context.current
          if (restoredContext.active)
            restoredContext.requestConfirmation({
              action: 'leave',
              title: 'Leave this page?',
              description: restoredContext.message,
              onConfirm: () => {
                navigating = true
                allowNextPopState.current = true
                window.history.go(-2)
                window.setTimeout(() => {
                  navigating = false
                }, 1000)
              },
            })
        }
        return
      }

      const activeContext = context.current
      const currentGuard = guard.current
      const eventState: unknown = event.state
      const reachedGuardEntry =
        isHistoryState(eventState) &&
        eventState[guardStateKey] === currentGuard?.id
      if (!activeContext.active) {
        if (
          currentGuard &&
          !reachedGuardEntry &&
          window.location.href === currentGuard.url
        ) {
          event.stopImmediatePropagation()
          skipNextPopState.current = true
          window.history.back()
        }
        return
      }
      if (!currentGuard || reachedGuardEntry) return

      event.stopImmediatePropagation()
      restoringGuard.current = true
      pendingHistoryPrompt.current = true
      window.history.forward()
    }
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('click', beforeLink, true)
    window.addEventListener('popstate', beforeHistoryTraversal, true)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      window.removeEventListener('click', beforeLink, true)
      window.removeEventListener('popstate', beforeHistoryTraversal, true)
    }
  }, [])
}
