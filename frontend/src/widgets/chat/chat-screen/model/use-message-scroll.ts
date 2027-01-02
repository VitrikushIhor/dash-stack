'use client'

import {
  type FocusEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react'
import {
  type Range,
  defaultRangeExtractor,
  elementScroll,
  useVirtualizer,
} from '@tanstack/react-virtual'
import { CHAT_ROW, type ChatRow, findFirstRowAfter } from './chat-rows'
import { useSeenMessages } from './use-seen-messages'
import { isIos, useStillArea } from './use-still-area'

const OVERSCAN_COUNT = 8
/** So far from the end the person still counts as reading the newest messages. */
const END_DISTANCE_PX = 32
const LOAD_OLDER_DISTANCE_PX = 400

const LINE_ROW_HEIGHT_PX = 36
const MESSAGE_PADDING_PX = 24
const TEXT_LINE_HEIGHT_PX = 22
const TEXT_LINE_LENGTH = 60

const PADDING_PX = 16
/** At the end of the chat the last message counts as seen. Only its time can be behind the edge. */
const SEEN_TOLERANCE_PX = END_DISTANCE_PX - PADDING_PX
/** The state of older messages stands above the first row. */
const OLDER_STATE_HEIGHT_PX = 56

function estimateRowHeight(row: ChatRow): number {
  if (row.kind !== CHAT_ROW.MESSAGE) return LINE_ROW_HEIGHT_PX

  const length = row.message.body?.length ?? 0

  return (
    MESSAGE_PADDING_PX +
    TEXT_LINE_HEIGHT_PX * Math.max(Math.ceil(length / TEXT_LINE_LENGTH), 1)
  )
}

/** The last row, whichever it is at that moment. */
const END = Symbol('end')

const getNewestSeq = (rows: readonly ChatRow[]): number => {
  const last = rows.at(-1)

  return last?.kind === CHAT_ROW.MESSAGE ? last.message.seq : 0
}

type UseMessageScrollOptions = {
  rows: readonly ChatRow[]
  hasOlder: boolean
  canLoadOlder: boolean
  isTabVisible: boolean
  /** The page must not be added before the function resolves */
  onLoadOlder: (waitUntilStill: () => Promise<void>) => void
  /** Called with the greatest `seq` that the person has seen in a visible tab */
  onSeen: (seq: number) => void
  /** Tells whether the end of the chat is on the screen */
  onFollowingChange: (isFollowing: boolean) => void
}

/**
 * The scroll area of a chat. It opens at the "New messages" line or at the end, keeps its place when
 * older messages come above, and follows new messages only while the person is at the end.
 */
export function useMessageScroll({
  rows,
  hasOlder,
  canLoadOlder,
  isTabVisible,
  onLoadOlder,
  onSeen,
  onFollowingChange,
}: UseMessageScrollOptions) {
  const areaRef = useRef<HTMLDivElement>(null)
  const isFollowing = useRef(false)
  const lastTop = useRef(0)
  /** The newest message that was there when the area was last put in its place; 0 before that */
  const placedSeq = useRef(0)
  /** Where the area was put. The person has not moved it since then. */
  const place = useRef<string | typeof END | null>(null)

  const isLettingGo = useRef(false)
  const focusedKey = useRef<string | undefined>(undefined)
  const { isMoving, waitUntilStill } = useStillArea(areaRef)
  const checkSeen = useSeenMessages({
    areaRef,
    isTabVisible,
    tolerancePx: SEEN_TOLERANCE_PX,
    onSeen,
  })

  const getScrollElement = useCallback(() => areaRef.current, [])
  const getItemKey = useCallback((index: number) => rows[index].key, [rows])

  /** The row with the focus stays on the page, or the keys would stop to scroll. */
  const extractRange = (range: Range): number[] => {
    const indexes = defaultRangeExtractor(range)
    const focused = focusedKey.current
      ? rows.findIndex(({ key }) => key === focusedKey.current)
      : -1
    if (focused === -1 || indexes.includes(focused)) return indexes

    return [...indexes, focused].sort((one, other) => one - other)
  }

  /**
   * A screen reader and the search of the browser scroll without any input. At the end it is the
   * browser that moved the area, because the content became shorter.
   */
  const noteMove = () => {
    const area = areaRef.current
    if (!area) return

    const { scrollTop, scrollHeight, clientHeight } = area
    const isAtBottom = scrollHeight - clientHeight - scrollTop <= 1
    if (scrollTop < lastTop.current && !isAtBottom) place.current = null
  }

  const rememberTop = () => {
    lastTop.current = areaRef.current?.scrollTop ?? 0
  }

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement,
    getItemKey,
    estimateSize: (index) => estimateRowHeight(rows[index]),
    overscan: OVERSCAN_COUNT,
    rangeExtractor: extractRange,
    scrollToFn: (offset, options, instance) => {
      if (isLettingGo.current) return

      noteMove()
      elementScroll(offset, options, instance)
      rememberTop()
    },
    paddingStart: hasOlder ? OLDER_STATE_HEIGHT_PX : PADDING_PX,
    paddingEnd: PADDING_PX,
    scrollPaddingStart: PADDING_PX,
    // Keeps the message under the eyes of the person when rows come above it.
    anchorTo: 'end',
    scrollEndThreshold: END_DISTANCE_PX,
  })

  // Without this rule the virtualizer saves the corrections of heights and applies all of them when
  // the scroll ends.
  useLayoutEffect(() => {
    if (!isIos()) return

    virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (
      { start },
      _delta,
      { scrollOffset }
    ) => !isMoving() && start < (scrollOffset ?? 0)
  }, [virtualizer, isMoving])

  const newestSeq = getNewestSeq(rows)
  const oldestKey = rows.find(({ kind }) => kind === CHAT_ROW.MESSAGE)?.key
  const areaHeight = virtualizer.scrollRect?.height ?? 0
  const totalHeight = virtualizer.getTotalSize()

  const setFollowing = (next: boolean) => {
    isFollowing.current = next
    onFollowingChange(next && isTabVisible)
  }

  const goTo = (next: string | typeof END) => {
    place.current = next
    if (next === END) {
      virtualizer.scrollToEnd()
      setFollowing(true)

      return
    }

    const index = rows.findIndex(({ key }) => key === next)
    virtualizer.scrollToIndex(index, { align: 'start' })
    const start = virtualizer.getOffsetForIndex(index, 'start')?.[0] ?? 0
    // It ends at the last message when everything after the row fits.
    setFollowing(
      virtualizer.getTotalSize() - start <= areaHeight + END_DISTANCE_PX
    )
  }

  const loadOlder = () => onLoadOlder(waitUntilStill)

  const handleMove = () => {
    const area = areaRef.current
    if (!area || placedSeq.current === 0) return

    checkSeen()
    if (!isTabVisible || !canLoadOlder) return
    if (area.scrollTop < LOAD_OLDER_DISTANCE_PX) loadOlder()
  }

  // Nothing moves in a background tab: the person finds the chat as they left it, then the place
  // where the new messages start.
  useLayoutEffect(() => {
    const isFirstTime = placedSeq.current === 0
    if (!isTabVisible || newestSeq <= placedSeq.current) return

    const firstNew = findFirstRowAfter(rows, placedSeq.current)
    const line = rows.find(({ kind }) => kind === CHAT_ROW.UNREAD)
    placedSeq.current = newestSeq

    if (isFirstTime) goTo(line?.key ?? END)
    // Not to the end: when many messages come at once, none of them is skipped.
    else if (isFollowing.current) goTo(rows[firstNew].key)
    // Only a new message or the return to the tab moves the area.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newestSeq, isTabVisible])

  // With a few unread messages the first page is shorter than the screen, so the older one comes at
  // once, while the virtualizer is still on its way. It remembers only the index of the row.
  useLayoutEffect(() => {
    if (place.current) goTo(isFollowing.current ? END : place.current)
    // Only older messages above the first one matter here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oldestKey])

  // The end moves when a height turns out to be different from the estimate, and when the keyboard of
  // a phone makes the area smaller.
  useLayoutEffect(() => {
    const isPlaced = placedSeq.current === newestSeq
    if (areaHeight > 0 && isPlaced && isFollowing.current) {
      virtualizer.scrollToEnd()
    }
    // A new message is the business of the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaHeight, totalHeight])

  useEffect(() => {
    onFollowingChange(isFollowing.current && isTabVisible)
  }, [isTabVisible, onFollowingChange])

  // After every render: the rows, their heights or the visibility can have changed.
  useEffect(handleMove)

  const handleScroll = () => {
    const area = areaRef.current
    if (!area) return

    const { scrollTop, scrollHeight, clientHeight } = area
    const isAtEnd = scrollHeight - clientHeight - scrollTop <= END_DISTANCE_PX
    noteMove()
    if (isAtEnd) setFollowing(true)
    else if (place.current === null) setFollowing(false)
    rememberTop()
    handleMove()
  }

  const handleUserInput = () => {
    if (place.current === null) return

    place.current = null
    // The virtualizer can still be on its way to a row, and a new target is the only way to stop it.
    // The area itself must not move: the browser has often scrolled already.
    isLettingGo.current = true
    virtualizer.scrollBy(0)
    isLettingGo.current = false
  }

  const handleFocus = ({ target }: FocusEvent<HTMLElement>) => {
    const row = target.closest<HTMLElement>('[data-index]')
    focusedKey.current = row ? rows[Number(row.dataset.index)]?.key : undefined
  }

  const handleBlur = () => {
    focusedKey.current = undefined
  }

  const areaProps = {
    ref: areaRef,
    // Messages have nothing to focus, so the area itself takes the keys that scroll.
    tabIndex: 0,
    onScroll: handleScroll,
    onWheel: handleUserInput,
    onTouchMove: handleUserInput,
    onPointerDown: handleUserInput,
    onKeyDown: handleUserInput,
    onFocus: handleFocus,
    onBlur: handleBlur,
  }

  return { areaProps, virtualizer, loadOlder }
}
