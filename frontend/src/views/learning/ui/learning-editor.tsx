'use client'

import { learningErrorMessage } from '@/entities/learning'
import {
  LearningEditorForm,
  LearningEditorSkeleton,
} from '@/features/learning/edit-test'
import {
  LearningAuthGate,
  LearningPageError,
} from '@/widgets/learning/page-state'
import { useLearningEditorPage } from '../model/use-learning-editor-page'

type EditorPage = ReturnType<typeof useLearningEditorPage>

function LearningEditorContent({
  testId,
  page,
}: {
  testId: string
  page: EditorPage
}) {
  const { actorId, draft, isLoading, error, loadLatest, retry } = page
  if (isLoading) return <LearningEditorSkeleton />
  if (!draft)
    return (
      <LearningPageError
        title='Draft unavailable'
        message={learningErrorMessage(error)}
        reset={retry}
      />
    )
  return (
    <LearningEditorForm
      key={`${actorId}:${testId}`}
      testId={testId}
      initialDraft={draft}
      loadLatest={loadLatest}
    />
  )
}

export function LearningEditor({ testId }: { testId: string }) {
  const page = useLearningEditorPage(testId)

  return (
    <LearningAuthGate
      authState={page.authState}
      onRetry={page.retrySession}
      loading={<LearningEditorSkeleton />}
      signInTitle='Sign in to edit this test'
      signInDescription='Only the test author can change its draft.'
    >
      <LearningEditorContent testId={testId} page={page} />
    </LearningAuthGate>
  )
}
