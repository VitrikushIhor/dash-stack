'use client'

import { useRef } from 'react'
import { toast } from 'sonner'
import { learningTopicDraftContentSchema } from '@/entities/learning'
import { useSaveLearningTopicDraftMutation } from '../api/use-save-learning-topic-draft-mutation'
import { initialFeedback } from './learning-topic-editor-operations'
import type { TopicOperationDeps } from './topic-operation-deps'

type SaveDeps = Pick<
  TopicOperationDeps,
  'topicId' | 'draft' | 'session' | 'isActive'
>

export function useTopicSave({ topicId, draft, session, isActive }: SaveDeps) {
  const saveLock = useRef(false)
  const mutation = useSaveLearningTopicDraftMutation({
    onSuccess: (result, { content, exerciseOrder }) => {
      if (!isActive()) return
      draft.markSaved(result.revision, content, exerciseOrder)
      session.setFeedback(initialFeedback)
      toast.success('Topic draft saved.')
    },
    onError: (error) => session.reportFailure(error),
    onSettled: () => {
      saveLock.current = false
    },
  })

  const run = () => {
    if (saveLock.current) return
    const snapshot = structuredClone(draft.content)
    const parsed = learningTopicDraftContentSchema.safeParse(snapshot)
    if (!parsed.success) {
      const message =
        'The topic draft contains invalid content. Review the fields and try again.'
      toast.error(message)
      session.setFeedback((current) => ({ ...current, error: message }))
      return
    }
    saveLock.current = true
    session.setFeedback((current) => ({ ...current, error: null }))
    mutation.mutate({
      topicId,
      revision: draft.revision,
      content: parsed.data,
      exerciseOrder: [...draft.exerciseOrder],
    })
  }

  return { isPending: mutation.isPending, run }
}
