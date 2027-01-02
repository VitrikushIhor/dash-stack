'use client'

import { useEffect, useRef } from 'react'

type UseLoadMoreFocusOptions = {
  count: number
  isLoadingMore: boolean
  onFocusLost: () => void
}

/**
 * After "Load more" the focus moves to the link of the first new item. It stays where it is when the
 * person has gone to another element in the meantime, and on the button after a failure.
 */
export function useLoadMoreFocus({
  count,
  isLoadingMore,
  onFocusLost,
}: UseLoadMoreFocusOptions) {
  const listRef = useRef<HTMLUListElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const firstNewIndex = useRef<number | null>(null)

  useEffect(() => {
    const index = firstNewIndex.current
    if (index === null || isLoadingMore) return

    firstNewIndex.current = null
    const active = document.activeElement
    const isButtonGone = active === document.body
    if (!isButtonGone && active !== buttonRef.current) return

    const firstNew = listRef.current?.children[index]?.querySelector('a')
    if (firstNew) firstNew.focus()
    else if (isButtonGone) onFocusLost()
  }, [count, isLoadingMore, onFocusLost])

  const rememberEnd = () => {
    firstNewIndex.current = count
  }

  return { listRef, buttonRef, rememberEnd }
}
