'use client'

import {
  isLearningAccessDenied,
  learningErrorMessage,
} from '@/entities/learning'
import {
  LearningAuthGate,
  LearningPageError,
} from '@/widgets/learning/page-state'
import {
  LearningTopicEditorForm,
  LearningTopicEditorSkeleton,
} from '@/widgets/learning/topic-editor'
import { useLearningTopicEditorPage } from '../model/use-learning-topic-editor-page'

type TopicEditorPage = ReturnType<typeof useLearningTopicEditorPage>

function draftUnavailableMessage(hasDraft: boolean, error: unknown): string {
  return hasDraft
    ? 'The loaded draft did not match this topic. Retry before editing.'
    : learningErrorMessage(error)
}

function LearningTopicEditorContent({
  topicId,
  page,
}: {
  topicId: string
  page: TopicEditorPage
}) {
  const { actorId, draft, isLoading, error, loadLatest, retry } = page
  if (isLearningAccessDenied(error))
    return (
      <LearningPageError
        title='Topic draft unavailable'
        message={learningErrorMessage(error)}
        reset={retry}
      />
    )
  if (isLoading) return <LearningTopicEditorSkeleton />
  if (actorId === null || draft?.topicId !== topicId)
    return (
      <LearningPageError
        title='Topic draft unavailable'
        message={draftUnavailableMessage(Boolean(draft), error)}
        reset={retry}
      />
    )
  return (
    <LearningTopicEditorForm
      key={`${actorId}:${topicId}`}
      topicId={topicId}
      actorId={actorId}
      initialDraft={draft}
      loadLatest={loadLatest}
    />
  )
}

export function LearningTopicEditor({ topicId }: { topicId: string }) {
  const page = useLearningTopicEditorPage(topicId)

  return (
    <LearningAuthGate
      authState={page.authState}
      onRetry={page.retrySession}
      loading={<LearningTopicEditorSkeleton />}
      signInTitle='Sign in to edit this topic'
      signInDescription='Only the topic author can change its draft.'
    >
      <LearningTopicEditorContent topicId={topicId} page={page} />
    </LearningAuthGate>
  )
}
