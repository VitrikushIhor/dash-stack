'use client'

import { type ReactNode, useSyncExternalStore } from 'react'

type SiteHeaderActionsProps = {
  children: ReactNode
  fallback: ReactNode
}

const subscribe = () => () => undefined
const getClientSnapshot = () => true
const getServerSnapshot = () => false

export function SiteHeaderActions({
  children,
  fallback,
}: SiteHeaderActionsProps) {
  const isHydrated = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  )

  return isHydrated ? children : fallback
}
