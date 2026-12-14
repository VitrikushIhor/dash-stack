'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { parseAsBoolean, useQueryState } from 'nuqs'
import { ROUTES } from '@/shared/config'
import {
  TOPIC_DELETION_CHOICE,
  type TopicDeletionChoice,
  isDefinitiveLearningFailure,
  isTopicDeletionChoice,
  learningErrorMessage,
  learningQueryKeys,
} from '@/entities/learning'
import { useDeleteLearningTopicMutation } from '../api/use-delete-learning-topic-mutation'

type TopicDeletionOperation = {
  readonly choice: TopicDeletionChoice
  readonly operationId: string
  readonly expectedRevision: number
}

const DELETE_TOPIC_QUERY_KEY = 'learning-delete-topic'

// An uncertain failure keeps the operation so a retry replays the same idempotent
// request; a definitive failure releases it for a fresh choice and revision.
export function useLearningTopicDeletion({
  topicId,
  actorId,
  revision,
}: {
  topicId: string
  actorId: string
  revision: number
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const mutation = useDeleteLearningTopicMutation()
  const [openFlag, setOpenFlag] = useQueryState(
    DELETE_TOPIC_QUERY_KEY,
    parseAsBoolean
  )
  const isOpen = openFlag === true
  const [selectedChoice, setSelectedChoice] = useState<TopicDeletionChoice>(
    TOPIC_DELETION_CHOICE.KEEP_PRIVATE
  )
  const [pendingOperation, setPendingOperation] =
    useState<TopicDeletionOperation | null>(null)
  const [error, setError] = useState<string | null>(null)
  const operationRef = useRef<TopicDeletionOperation | null>(null)

  const releaseOperation = () => {
    operationRef.current = null
    setPendingOperation(null)
  }

  // Kept exercises join the owner's library and deleted ones leave the copy sources.
  const refreshAfterDeletion = () => {
    queryClient.removeQueries({
      queryKey: learningQueryKeys.topicDraft(actorId, topicId),
    })
    void queryClient.invalidateQueries({
      queryKey: learningQueryKeys.ownedTestLibraryPrefix(),
    })
    void queryClient.invalidateQueries({
      queryKey: learningQueryKeys.copySourcesPrefix(),
    })
  }

  const confirm = async () => {
    const operation = operationRef.current ?? {
      choice: selectedChoice,
      operationId: crypto.randomUUID(),
      expectedRevision: revision,
    }
    operationRef.current = operation
    setPendingOperation(operation)
    setError(null)
    try {
      await mutation.mutateAsync({ topicId, ...operation })
      releaseOperation()
      refreshAfterDeletion()
      router.push(ROUTES.learningTests)
    } catch (failure: unknown) {
      if (isDefinitiveLearningFailure(failure)) releaseOperation()
      setError(learningErrorMessage(failure))
    }
  }

  const selectChoice = (value: string) => {
    if (pendingOperation === null && isTopicDeletionChoice(value)) {
      setSelectedChoice(value)
    }
  }

  const changeOpen = (open: boolean) => {
    if (!mutation.isPending) void setOpenFlag(open ? true : null)
  }

  return {
    isOpen,
    open: () => void setOpenFlag(true),
    changeOpen,
    choice: pendingOperation?.choice ?? selectedChoice,
    selectChoice,
    isChoiceLocked: pendingOperation !== null || mutation.isPending,
    isPending: mutation.isPending,
    error,
    confirm,
  }
}
