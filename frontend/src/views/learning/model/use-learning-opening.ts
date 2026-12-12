'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { learningApi } from '../api/learning-api'
import {
  isLearningOpeningTicketExpired,
  learningErrorMessage,
} from './learning-errors'
import { observeLearningOpening } from './observe-learning-opening'

export type OpenedLearningTest = Awaited<
  ReturnType<typeof learningApi.openTest>
>

export function useLearningOpening(
  testId: string,
  enabled: boolean,
  isActive: () => boolean,
  topicId?: string
) {
  const [opened, setOpened] = useState<OpenedLearningTest | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ticketRef = useRef<string | null>(null)
  const requestRef = useRef<Promise<OpenedLearningTest> | null>(null)

  const begin = useCallback(() => {
    if (!requestRef.current) {
      requestRef.current = (async () => {
        const ticket =
          ticketRef.current ??
          (topicId
            ? await learningApi.issueExerciseOpeningTicket(topicId, testId)
            : await learningApi.issueOpeningTicket(testId)
          ).ticket
        ticketRef.current = ticket
        return topicId
          ? learningApi.openExercise(topicId, testId, ticket)
          : learningApi.openTest(testId, ticket)
      })()
    }
    return requestRef.current
  }, [testId, topicId])

  useEffect(() => {
    if (!enabled) return
    let mounted = true
    observeLearningOpening(begin(), {
      isMounted: () => mounted,
      isActive,
      onSuccess: (response) => {
        setOpened(response)
        setError(null)
      },
      onFailure: (failure) => {
        if (isLearningOpeningTicketExpired(failure)) ticketRef.current = null
        setError(learningErrorMessage(failure, 'The test could not be opened.'))
      },
    })
    return () => {
      mounted = false
    }
  }, [begin, enabled, isActive])

  const retry = () => {
    if (!isActive()) {
      window.location.reload()
      return
    }
    requestRef.current = null
    setError(null)
    void begin()
      .then((response) => {
        if (isActive()) setOpened(response)
      })
      .catch((failure: unknown) => {
        if (isLearningOpeningTicketExpired(failure)) ticketRef.current = null
        if (isActive())
          setError(
            learningErrorMessage(failure, 'The test could not be opened.')
          )
      })
  }
  const reset = useCallback(() => {
    ticketRef.current = null
    requestRef.current = null
    setOpened(null)
    setError(null)
  }, [])
  const invalidate = useCallback(() => {
    reset()
    setError('Reopen this test to start a new attempt.')
  }, [reset])

  return {
    opened,
    error,
    isLoading: enabled && !opened && !error,
    retry,
    reset,
    invalidate,
  }
}
