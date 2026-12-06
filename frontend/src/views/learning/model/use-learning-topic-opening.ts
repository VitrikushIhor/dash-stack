'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { learningTopicPlayerApi } from '../api/topic-player-api'
import {
  isLearningOpeningTicketExpired,
  learningErrorMessage,
} from './learning-errors'

export type OpenedLearningTopic = Awaited<
  ReturnType<typeof learningTopicPlayerApi.openTopic>
>

export function useLearningTopicOpening(
  topicId: string,
  enabled: boolean,
  isActive: () => boolean
) {
  const [opened, setOpened] = useState<OpenedLearningTopic | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ticketRef = useRef<string | null>(null)
  const requestRef = useRef<Promise<OpenedLearningTopic> | null>(null)

  const begin = useCallback(() => {
    if (!requestRef.current) {
      requestRef.current = (async () => {
        const ticket =
          ticketRef.current ??
          (await learningTopicPlayerApi.issueTopicOpeningTicket(topicId)).ticket
        ticketRef.current = ticket
        return learningTopicPlayerApi.openTopic(topicId, ticket)
      })()
    }
    return requestRef.current
  }, [topicId])

  useEffect(() => {
    if (!enabled) return
    let mounted = true
    void begin()
      .then((response) => {
        if (mounted && isActive()) {
          setOpened(response)
          setError(null)
        }
      })
      .catch((failure: unknown) => {
        if (isLearningOpeningTicketExpired(failure)) ticketRef.current = null
        if (mounted && isActive())
          setError(
            learningErrorMessage(failure, 'The topic could not be opened.')
          )
      })
    return () => {
      mounted = false
    }
  }, [begin, enabled, isActive])

  useEffect(() => {
    const recheckAccessAfterRestore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', recheckAccessAfterRestore)
    return () =>
      window.removeEventListener('pageshow', recheckAccessAfterRestore)
  }, [])

  const retry = useCallback(() => {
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
            learningErrorMessage(failure, 'The topic could not be opened.')
          )
      })
  }, [begin, isActive])

  return {
    opened,
    error,
    isLoading: enabled && !opened && !error,
    retry,
  }
}
