'use client'

import { useCallback, useEffect, useRef } from 'react'

export function useLearningPageLifetime() {
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const isActive = useCallback(() => active.current, [])
  const deactivate = useCallback(() => {
    active.current = false
  }, [])
  return { isActive, deactivate }
}
