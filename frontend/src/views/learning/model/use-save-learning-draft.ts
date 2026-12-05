'use client'

import { useRef } from 'react'
import { useSaveLearningDraftMutation } from '../api/mutations/use-save-learning-draft-mutation'
import type { LearningDraft } from './learning-content'

export function useSaveLearningDraft({
  testId,
  onSaved,
  onFailure,
  isActive,
}: {
  testId: string
  onSaved: (revision: number, snapshot: LearningDraft) => void
  onFailure: (error: unknown) => void
  isActive: () => boolean
}) {
  const busyRef = useRef(false)
  const mutation = useSaveLearningDraftMutation({
    onSuccess: (saved, { snapshot }) => {
      if (isActive()) onSaved(saved.revision, snapshot)
    },
    onError: (error) => {
      if (isActive()) onFailure(error)
    },
    onSettled: () => {
      busyRef.current = false
    },
  })
  return {
    isSaving: mutation.isPending,
    save: (snapshot: LearningDraft, revision: number) => {
      if (busyRef.current) return
      busyRef.current = true
      mutation.mutate({ testId, snapshot, revision })
    },
  }
}
