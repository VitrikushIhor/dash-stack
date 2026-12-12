'use client'

import { type SetStateAction, useCallback, useMemo, useState } from 'react'
import { type LearningDraft, type LearningGroup } from '@/entities/learning'
import type { learningApi } from '../api/learning-api'

export type LearningDraftView = Awaited<ReturnType<typeof learningApi.getDraft>>

export function useLearningDraftState(initialDraft: LearningDraftView) {
  const [content, setContent] = useState(initialDraft.content)
  const [saved, setSaved] = useState({
    revision: initialDraft.revision,
    content: initialDraft.content,
  })
  const [accessRevision, setAccessRevision] = useState(
    initialDraft.accessRevision
  )
  const [topicId, setTopicId] = useState(initialDraft.topicId)
  const dirty = useMemo(
    () => JSON.stringify(content) !== JSON.stringify(saved.content),
    [content, saved.content]
  )

  const setTitle = useCallback(
    (title: string) => setContent((current) => ({ ...current, title })),
    []
  )
  const setDescription = useCallback(
    (description: string) =>
      setContent((current) => ({ ...current, description })),
    []
  )
  const setGroups = useCallback((update: SetStateAction<LearningGroup[]>) => {
    setContent((current) => ({
      ...current,
      groups: typeof update === 'function' ? update(current.groups) : update,
    }))
  }, [])
  const markSaved = useCallback((revision: number, snapshot: LearningDraft) => {
    setSaved({ revision, content: snapshot })
  }, [])
  const applyLatest = useCallback((latest: LearningDraftView) => {
    setContent(latest.content)
    setSaved({ revision: latest.revision, content: latest.content })
    setAccessRevision(latest.accessRevision)
    setTopicId(latest.topicId)
  }, [])

  return {
    content,
    topicId,
    title: content.title,
    description: content.description,
    groups: content.groups,
    revision: saved.revision,
    accessRevision,
    dirty,
    setTitle,
    setDescription,
    setGroups,
    setAccessRevision,
    markSaved,
    applyLatest,
  }
}
