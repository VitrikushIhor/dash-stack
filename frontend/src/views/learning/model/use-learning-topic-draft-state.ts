'use client'

import { useCallback, useMemo, useState } from 'react'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import type { LearningTopicDraft } from './learning-topic-content.schema'
import {
  TOPIC_EXERCISE_REMOVAL_RESULT,
  type TopicExerciseRemovalResult,
} from './learning-topic-exercise'

type TopicDraftView = Awaited<ReturnType<typeof topicAuthoringApi.getDraft>>

export function useLearningTopicDraftState(initialDraft: TopicDraftView) {
  const [content, setContent] = useState(initialDraft.content)
  const [exercises, setExercises] = useState(initialDraft.exercises)
  const [saved, setSaved] = useState({
    revision: initialDraft.revision,
    content: initialDraft.content,
  })
  const dirty = useMemo(
    () => JSON.stringify(content) !== JSON.stringify(saved.content),
    [content, saved.content]
  )

  const update = useCallback(
    <Key extends keyof LearningTopicDraft['content']>(
      key: Key,
      value: LearningTopicDraft['content'][Key]
    ) => {
      setContent((current) => ({ ...current, [key]: value }))
    },
    []
  )
  const setTitle = useCallback(
    (title: string) => update('title', title),
    [update]
  )
  const setDescription = useCallback(
    (description: string) => update('description', description),
    [update]
  )
  const setEnglishLevel = useCallback(
    (englishLevel: LearningTopicDraft['content']['englishLevel']) =>
      update('englishLevel', englishLevel),
    [update]
  )
  const setMaterials = useCallback(
    (materials: LearningTopicDraft['content']['materials']) =>
      update('materials', materials),
    [update]
  )
  const markSaved = useCallback(
    (revision: number, snapshot: LearningTopicDraft['content']) => {
      setSaved({ revision, content: snapshot })
    },
    []
  )
  const markPublished = useCallback(() => {
    setExercises((current) =>
      current
        .filter((exercise) => exercise.draftPosition !== null)
        .map((exercise) => ({
          ...exercise,
          publishedPosition: exercise.draftPosition,
        }))
    )
  }, [])
  const addCopiedExercise = useCallback(
    (
      exercise: Omit<TopicDraftView['exercises'][number], 'draftPosition'>,
      revision: number
    ) => {
      setExercises((current) => {
        const position =
          current.reduce(
            (maximum, item) =>
              item.draftPosition === null
                ? maximum
                : Math.max(maximum, item.draftPosition),
            -1
          ) + 1
        return [...current, { ...exercise, draftPosition: position }]
      })
      setSaved((current) => ({ ...current, revision }))
    },
    []
  )
  const markExerciseRemoved = useCallback(
    (testId: string, result: TopicExerciseRemovalResult, revision: number) => {
      setExercises((current) => {
        const remaining = current.flatMap((exercise) => {
          if (exercise.testId !== testId) return [{ ...exercise }]
          return result === TOPIC_EXERCISE_REMOVAL_RESULT.REMOVED_FROM_DRAFT
            ? [{ ...exercise, draftPosition: null }]
            : []
        })

        const orderedDraft = remaining
          .flatMap((exercise) =>
            exercise.draftPosition === null
              ? []
              : [{ exercise, position: exercise.draftPosition }]
          )
          .sort((left, right) => left.position - right.position)
        orderedDraft.forEach(({ exercise }, position) => {
          exercise.draftPosition = position
        })
        return remaining
      })
      setSaved((current) => ({ ...current, revision }))
    },
    []
  )
  const refreshExercises = useCallback(
    (latestExercises: TopicDraftView['exercises'], revision: number) => {
      setExercises(latestExercises)
      setSaved((current) => ({ ...current, revision }))
    },
    []
  )
  const applyLatest = useCallback((draft: TopicDraftView) => {
    setContent(draft.content)
    setExercises(draft.exercises)
    setSaved({ revision: draft.revision, content: draft.content })
  }, [])
  return {
    content,
    exercises,
    revision: saved.revision,
    dirty,
    setTitle,
    setDescription,
    setEnglishLevel,
    setMaterials,
    markSaved,
    markPublished,
    addCopiedExercise,
    markExerciseRemoved,
    refreshExercises,
    applyLatest,
  }
}
