'use client'

import { useCallback, useRef, useState } from 'react'
import { parseAsStringLiteral, useQueryState } from 'nuqs'
import { useLearningPageLifetime } from './use-learning-page-lifetime'

const actions = [
  'publish',
  'publish-topic',
  'visibility',
  'reload-draft',
  'remove-group',
  'remove-question',
  'change-question-type',
  'remove-exercise',
  'restart',
  'clear-answers',
  'latest-result',
  'leave',
] as const
export const LEARNING_CONFIRMATION_QUERY_KEY = 'learning-confirm'
type ConfirmationRequest = {
  action: (typeof actions)[number]
  title: string
  description: string
  onConfirm: () => void
}
export type RequestLearningConfirmation = (request: ConfirmationRequest) => void

export function useLearningConfirmation() {
  const { isActive } = useLearningPageLifetime()
  const [action, setAction] = useQueryState(
    LEARNING_CONFIRMATION_QUERY_KEY,
    parseAsStringLiteral(actions)
  )
  const [pending, setPending] = useState<ConfirmationRequest | null>(null)
  const pendingRef = useRef<ConfirmationRequest | null>(null)
  const request = useCallback<RequestLearningConfirmation>(
    (next) => {
      pendingRef.current = next
      setPending(next)
      void setAction(next.action)
    },
    [setAction]
  )
  const cancel = useCallback(() => {
    pendingRef.current = null
    setPending(null)
    void setAction(null)
  }, [setAction])
  const confirm = async () => {
    const accepted = pendingRef.current
    if (!accepted || action !== accepted.action) return
    pendingRef.current = null
    setPending(null)
    await setAction(null)
    if (isActive()) accepted.onConfirm()
  }
  return {
    request,
    cancel,
    confirm,
    pending,
    isOpen: pending !== null && action === pending.action,
  }
}
