'use client'

import { useEffect, useState } from 'react'

export function useLearningExpiry(expiresAt: string | null | undefined) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!expiresAt) return
    const interval = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(interval)
  }, [expiresAt])

  return expiresAt != null && now >= Date.parse(expiresAt)
}
