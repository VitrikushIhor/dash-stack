import { useCallback, useMemo, useRef, useState } from 'react'

export function useOperationSlot<T>() {
  const [operation, setOperation] = useState<T | null>(null)
  const ref = useRef<T | null>(null)
  const set = useCallback((next: T) => {
    ref.current = next
    setOperation(next)
  }, [])
  const clear = useCallback(() => {
    ref.current = null
    setOperation(null)
  }, [])
  return useMemo(
    () => ({ operation, ref, set, clear }),
    [operation, set, clear]
  )
}
