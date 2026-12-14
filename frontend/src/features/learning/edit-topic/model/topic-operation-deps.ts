import type { useLearningTopicDraftState } from './use-learning-topic-draft-state'
import type { useTopicEditorSession } from './use-topic-editor-session'
import type { useTopicLatestDraft } from './use-topic-latest-draft'

export type TopicOperationDeps = {
  readonly topicId: string
  readonly draft: ReturnType<typeof useLearningTopicDraftState>
  readonly session: ReturnType<typeof useTopicEditorSession>
  readonly latest: ReturnType<typeof useTopicLatestDraft>
  readonly isActive: () => boolean
}
