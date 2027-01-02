'use client'

import { useSyncExternalStore } from 'react'

const VISIBILITY_EVENT = 'visibilitychange'

function subscribe(onChange: () => void) {
  document.addEventListener(VISIBILITY_EVENT, onChange)

  return () => document.removeEventListener(VISIBILITY_EVENT, onChange)
}

const getSnapshot = () => document.visibilityState === 'visible'
const getServerSnapshot = () => true

/** False while the tab is in the background or the window is minimised. */
export function useIsTabVisible(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
