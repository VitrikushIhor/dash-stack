'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ROUTES } from '@/shared/config'
import {
  isLearningReceiptExpired,
  learningErrorMessage,
} from '@/entities/learning'
import { AUTH_STATE_STATUS, useCurrentUserState } from '@/entities/user'
import { useCreateLearningTopicMutation } from '../api/mutations/use-create-learning-topic-mutation'
import { useLearningPageLifetime } from './use-learning-page-lifetime'

export function useCreateLearningTopic() {
  const router = useRouter()
  const { isActive } = useLearningPageLifetime()
  const busyRef = useRef(false)
  const navigationStartedRef = useRef(false)
  const [isNavigating, setIsNavigating] = useState(false)
  const { authState, refetch } = useCurrentUserState()
  const currentActorId =
    authState.status === AUTH_STATE_STATUS.AUTHENTICATED
      ? authState.user.id
      : null
  const currentActorIdRef = useRef(currentActorId)
  useEffect(() => {
    currentActorIdRef.current = currentActorId
  }, [currentActorId])
  const operationActorIdRef = useRef<string | null>(null)
  const operationIdsByActorRef = useRef(new Map<string, string>())
  const mutation = useCreateLearningTopicMutation({
    onSuccess: ({ topicId }) => {
      if (!isActive()) return
      const operationActorId = operationActorIdRef.current
      if (operationActorId !== null) {
        operationIdsByActorRef.current.delete(operationActorId)
      }
      operationActorIdRef.current = null
      if (
        operationActorId === null ||
        currentActorIdRef.current !== operationActorId
      ) {
        return
      }
      toast.success('Topic created.')
      navigationStartedRef.current = true
      setIsNavigating(true)
      router.push(ROUTES.learningTopicEdit(topicId))
    },
    onError: (error) => {
      if (
        isActive() &&
        currentActorIdRef.current === operationActorIdRef.current
      ) {
        if (isLearningReceiptExpired(error)) {
          if (operationActorIdRef.current !== null) {
            operationIdsByActorRef.current.delete(operationActorIdRef.current)
          }
          operationActorIdRef.current = null
        }
        toast.error(learningErrorMessage(error, 'Could not create the topic.'))
      }
    },
    onSettled: () => {
      if (!navigationStartedRef.current) busyRef.current = false
    },
  })

  return {
    authState,
    retrySession: () => {
      void refetch()
    },
    isCreating: mutation.isPending,
    isNavigating,
    create: () => {
      if (
        authState.status !== AUTH_STATE_STATUS.AUTHENTICATED ||
        busyRef.current
      )
        return
      busyRef.current = true
      navigationStartedRef.current = false
      setIsNavigating(false)
      const actorId = authState.user.id
      operationActorIdRef.current = actorId
      let operationId = operationIdsByActorRef.current.get(actorId)
      if (operationId === undefined) {
        operationId = crypto.randomUUID()
        operationIdsByActorRef.current.set(actorId, operationId)
      }
      mutation.mutate(operationId)
    },
  }
}
