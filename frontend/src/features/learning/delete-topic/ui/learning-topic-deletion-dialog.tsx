'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import type { TopicDeletion } from './learning-topic-deletion-dialog-content'

const LearningTopicDeletionDialogContent = dynamic(() =>
  import('./learning-topic-deletion-dialog-content').then(
    (mod) => mod.LearningTopicDeletionDialogContent
  )
)

// The dialog chunk loads on the first open and stays mounted afterwards so the
// close animation can finish.
export function LearningTopicDeletionDialog({
  deletion,
  discardsUnsavedChanges,
}: {
  readonly deletion: TopicDeletion
  readonly discardsUnsavedChanges: boolean
}) {
  const [hasOpened, setHasOpened] = useState(deletion.isOpen)
  if (deletion.isOpen && !hasOpened) setHasOpened(true)
  if (!hasOpened) return null
  return (
    <LearningTopicDeletionDialogContent
      deletion={deletion}
      discardsUnsavedChanges={discardsUnsavedChanges}
    />
  )
}
