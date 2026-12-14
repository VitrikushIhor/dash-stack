'use client'

import { toast } from 'sonner'
import { canRestoreTopicExercise } from '@/entities/learning'
import { useRestoreLearningTopicExerciseMutation } from '../api/use-restore-learning-topic-exercise-mutation'
import {
  type RestorationOperation,
  initialFeedback,
} from './learning-topic-editor-operations'
import type { TopicOperationDeps } from './topic-operation-deps'

export function useTopicRestoration({
  topicId,
  draft,
  session,
  isActive,
}: Pick<TopicOperationDeps, 'topicId' | 'draft' | 'session' | 'isActive'>) {
  const { restorationSlot } = session
  const mutation = useRestoreLearningTopicExerciseMutation({
    onSuccess: (result) => {
      if (!isActive() || !restorationSlot.ref.current) return
      draft.markExerciseRestored(result.testId, result.revision)
      restorationSlot.clear()
      session.setFeedback(initialFeedback)
      toast.success('Exercise restored to the topic draft.')
    },
    onError: (error) => session.reportFailure(error),
  })

  const retry = () => {
    if (restorationSlot.ref.current) {
      mutation.mutate({ topicId, ...restorationSlot.ref.current })
    }
  }

  const start = (testId: string) => {
    const exercise = draft.exercises.find((item) => item.testId === testId)
    if (!exercise || !canRestoreTopicExercise(exercise)) return
    const operation: RestorationOperation = {
      testId,
      operationId: crypto.randomUUID(),
      expectedRevision: draft.revision,
    }
    restorationSlot.set(operation)
    mutation.mutate({ topicId, ...operation })
  }

  return { isPending: mutation.isPending, retry, start }
}
