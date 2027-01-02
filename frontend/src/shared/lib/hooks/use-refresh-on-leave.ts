'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

/**
 * For a change that the open page already shows, but the pages in the history do not: Next.js shows
 * them as they were. Refreshing at once would load this page again and drop its "Load more" pages,
 * so the refresh waits until the person leaves. Call the returned function after such a change.
 */
export function useRefreshOnLeave(): () => void {
  const router = useRouter()
  const hasChanged = useRef(false)

  useEffect(
    () => () => {
      if (hasChanged.current) router.refresh()
    },
    [router]
  )

  return useCallback(() => {
    hasChanged.current = true
  }, [])
}
