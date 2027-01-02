'use client'

import { type RefObject, useCallback, useEffect, useRef } from 'react'

const CHECK_INTERVAL_MS = 50
/** Longer than the virtualizer waits after a touch and after the last scroll event */
const STILL_AFTER_MS = 250

/** The same test as in the virtualizer. An iPad says that it is a Mac, but no Mac has touch. */
export function isIos(): boolean {
  const { userAgent, maxTouchPoints } = navigator

  return (
    /iP(?:hone|od|ad)/.test(userAgent) ||
    (userAgent.includes('Macintosh') && maxTouchPoints > 0)
  )
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Safari on iOS stops a scroll when a script moves the area, so the virtualizer saves its corrections
 * until the finger and the scroll have stopped. Rows that come above in the meantime would leave an
 * empty screen, and saved corrections of heights would throw the person back at the end. In other
 * browsers the area never counts as moving.
 */
export function useStillArea(areaRef: RefObject<HTMLElement | null>) {
  const isTouched = useRef(false)
  const movedAt = useRef(0)

  useEffect(() => {
    const area = areaRef.current
    if (!area) return undefined

    const handleMove = () => {
      movedAt.current = Date.now()
    }
    const handleTouch = ({ touches }: TouchEvent) => {
      isTouched.current = touches.length > 0
      handleMove()
    }
    const options = { passive: true }
    area.addEventListener('scroll', handleMove, options)
    area.addEventListener('touchstart', handleTouch, options)
    area.addEventListener('touchend', handleTouch, options)
    area.addEventListener('touchcancel', handleTouch, options)

    return () => {
      area.removeEventListener('scroll', handleMove)
      area.removeEventListener('touchstart', handleTouch)
      area.removeEventListener('touchend', handleTouch)
      area.removeEventListener('touchcancel', handleTouch)
    }
  }, [areaRef])

  const isMoving = useCallback(
    () =>
      isIos() &&
      (isTouched.current || Date.now() - movedAt.current < STILL_AFTER_MS),
    []
  )

  const waitUntilStill = useCallback(async () => {
    while (areaRef.current && isMoving()) await wait(CHECK_INTERVAL_MS)
  }, [areaRef, isMoving])

  return { isMoving, waitUntilStill }
}
