'use client'

import { type RefObject, useCallback, useEffect, useRef } from 'react'

/** A message that was only passed, or stood somewhere before its height was known, is not read. */
const SEEN_AFTER_MS = 400

/** The messages whose end, or whose only visible part, is inside of the scroll area. */
function findVisibleSeqs(area: HTMLElement, tolerancePx: number): number[] {
  const { top, bottom } = area.getBoundingClientRect()

  return [...area.querySelectorAll<HTMLElement>('[data-seq]')]
    .filter((element) => {
      const rect = element.getBoundingClientRect()
      const isEndVisible =
        rect.bottom > top && rect.bottom <= bottom + tolerancePx
      const fillsArea = rect.top <= top && rect.bottom > bottom

      return isEndVisible || fillsArea
    })
    .map(({ dataset }) => Number(dataset.seq))
}

type UseSeenMessagesOptions = {
  areaRef: RefObject<HTMLElement | null>
  isTabVisible: boolean
  /** So much of the end of a message can be behind the edge */
  tolerancePx: number
  /** Called with the greatest `seq` that has been on the screen for a moment */
  onSeen: (seq: number) => void
}

/** Call the returned function whenever messages can have moved. */
export function useSeenMessages({
  areaRef,
  isTabVisible,
  tolerancePx,
  onSeen,
}: UseSeenMessagesOptions): () => void {
  /** Since when each message has been on the screen without a break */
  const visibleSince = useRef<ReadonlyMap<number, number>>(new Map())
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const check = useCallback(
    function check() {
      clearTimeout(timer.current)
      const area = areaRef.current
      const now = Date.now()
      const seqs =
        area && isTabVisible ? findVisibleSeqs(area, tolerancePx) : []
      const since = new Map(
        seqs.map((seq) => [seq, visibleSince.current.get(seq) ?? now])
      )
      visibleSince.current = since

      const isSeen = (seq: number) =>
        now - (since.get(seq) ?? now) >= SEEN_AFTER_MS
      const seenSeq = Math.max(0, ...seqs.filter(isSeen))
      if (seenSeq > 0) onSeen(seenSeq)

      const waiting = seqs.filter((seq) => seq > seenSeq)
      if (waiting.length === 0) return

      const earliest = Math.min(...waiting.map((seq) => since.get(seq) ?? now))
      timer.current = setTimeout(check, earliest + SEEN_AFTER_MS - now)
    },
    [areaRef, isTabVisible, tolerancePx, onSeen]
  )

  useEffect(() => () => clearTimeout(timer.current), [])

  return check
}
