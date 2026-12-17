'use client'

import { useRef, useState } from 'react'
import {
  type LearningTestVisibility,
  isDefinitiveLearningFailure,
} from '@/entities/learning'
import {
  type LearningVisibilityOperation,
  useChangeLearningVisibilityMutation,
} from '../api/use-change-learning-visibility-mutation'
import {
  type LearningPublicationOperation,
  usePublishLearningTestMutation,
} from '../api/use-publish-learning-test-mutation'

export type LearningVisibility = LearningTestVisibility

export function useLearningPublication({
  testId,
  initialVisibility,
  onPublished,
  onVisibilityChanged,
  onFailure,
  isActive,
}: {
  testId: string
  initialVisibility: LearningVisibility | null
  onPublished: () => void
  onVisibilityChanged: (
    revision: number,
    visibility: LearningVisibility
  ) => Promise<void>
  onFailure: (error: unknown) => void
  isActive: () => boolean
}) {
  const [publicationOperation, setPublicationOperation] =
    useState<LearningPublicationOperation | null>(null)
  const [visibilityOperation, setVisibilityOperation] =
    useState<LearningVisibilityOperation | null>(null)
  const [currentVisibility, setCurrentVisibility] =
    useState<LearningVisibility | null>(initialVisibility)
  const [selectedVisibility, setSelectedVisibility] = useState<
    LearningVisibility | ''
  >('')
  const publishingRef = useRef(false)
  const changingAccessRef = useRef(false)
  const publication = usePublishLearningTestMutation({
    onTicket: (operation) => {
      if (isActive()) setPublicationOperation(operation)
    },
    onSuccess: () => {
      if (!isActive()) return
      setPublicationOperation(null)
      onPublished()
    },
    onError: (error) => {
      if (!isActive()) return
      if (isDefinitiveLearningFailure(error)) setPublicationOperation(null)
      onFailure(error)
    },
    onSettled: () => {
      publishingRef.current = false
    },
  })
  const access = useChangeLearningVisibilityMutation({
    onTicket: (operation) => {
      if (isActive()) setVisibilityOperation(operation)
    },
    onSuccess: async (result) => {
      if (!isActive()) return
      setVisibilityOperation(null)
      setCurrentVisibility(result.visibility)
      setSelectedVisibility('')
      await onVisibilityChanged(result.accessRevision, result.visibility)
    },
    onError: (error) => {
      if (!isActive()) return
      if (isDefinitiveLearningFailure(error)) setVisibilityOperation(null)
      onFailure(error)
    },
    onSettled: () => {
      changingAccessRef.current = false
    },
  })
  return {
    visibility: (selectedVisibility || currentVisibility || '') as
      LearningVisibility | '',
    setVisibility: setSelectedVisibility,
    hasVisibilityChange:
      selectedVisibility !== '' && selectedVisibility !== currentVisibility,
    isPublishing: publication.isPending,
    isChangingVisibility: access.isPending,
    hasPendingPublication: publicationOperation !== null,
    hasPendingVisibility: visibilityOperation !== null,
    publish: (revision: number) => {
      if (publishingRef.current || changingAccessRef.current) return
      publishingRef.current = true
      publication.mutate(publicationOperation ?? { testId, revision })
    },
    changeVisibility: ({
      revision,
      target,
    }: {
      revision: number
      target: LearningVisibility
    }) => {
      if (publishingRef.current || changingAccessRef.current) return
      changingAccessRef.current = true
      access.mutate(
        visibilityOperation ?? { testId, revision, visibility: target }
      )
    },
    reset: () => {
      setPublicationOperation(null)
      setVisibilityOperation(null)
      setSelectedVisibility('')
    },
  }
}
