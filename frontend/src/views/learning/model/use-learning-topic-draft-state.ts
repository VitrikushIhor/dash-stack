'use client'

import { useCallback, useMemo, useState } from 'react'
import type { topicAuthoringApi } from '../api/topic-authoring-api'
import type { LearningTopicDraft } from './learning-topic-content.schema'
import {
  getLearningTopicExerciseOrder,
  moveLearningTopicExercise,
} from './learning-topic-exercise-order'

type TopicDraftView = Awaited<ReturnType<typeof topicAuthoringApi.getDraft>>

export function useLearningTopicDraftState(initialDraft: TopicDraftView) {
  const [content, setContent] = useState(initialDraft.content)
  const [exercises, setExercises] = useState(initialDraft.exercises)
  const [saved, setSaved] = useState({
    revision: initialDraft.revision,
    content: initialDraft.content,
    exerciseOrder: getLearningTopicExerciseOrder(initialDraft.exercises),
  })
  const exerciseOrder = useMemo(
    () => getLearningTopicExerciseOrder(exercises),
    [exercises]
  )
  const dirty = useMemo(
    () =>
      JSON.stringify(content) !== JSON.stringify(saved.content) ||
      JSON.stringify(exerciseOrder) !== JSON.stringify(saved.exerciseOrder),
    [content, exerciseOrder, saved.content, saved.exerciseOrder]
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
    (
      revision: number,
      snapshot: LearningTopicDraft['content'],
      savedExerciseOrder: readonly string[]
    ) => {
      setSaved({
        revision,
        content: snapshot,
        exerciseOrder: [...savedExerciseOrder],
      })
    },
    []
  )
  const moveExercise = useCallback((testId: string, direction: -1 | 1) => {
    setExercises((current) =>
      moveLearningTopicExercise(current, testId, direction)
    )
  }, [])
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
      setSaved((current) => ({
        ...current,
        revision,
        exerciseOrder: [...current.exerciseOrder, exercise.testId],
      }))
    },
    []
  )
  const markExerciseRemoved = useCallback(
    (
      testId: string,
      result: 'DELETED' | 'KEPT_PRIVATE' | 'REMOVED_FROM_DRAFT',
      revision: number
    ) => {
      setExercises((current) => {
        const remaining = current.flatMap((exercise) => {
          if (exercise.testId !== testId) return [{ ...exercise }]
          return result === 'REMOVED_FROM_DRAFT'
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
      setSaved((current) => ({
        ...current,
        revision,
        exerciseOrder: current.exerciseOrder.filter(
          (currentTestId) => currentTestId !== testId
        ),
      }))
    },
    []
  )
  const markExerciseRestored = useCallback(
    (testId: string, revision: number) => {
      setExercises((current) => {
        const position =
          current.reduce(
            (maximum, exercise) =>
              exercise.draftPosition === null
                ? maximum
                : Math.max(maximum, exercise.draftPosition),
            -1
          ) + 1
        return current.map((exercise) =>
          exercise.testId === testId
            ? { ...exercise, draftPosition: position }
            : exercise
        )
      })
      setSaved((current) => ({
        ...current,
        revision,
        exerciseOrder: [...current.exerciseOrder, testId],
      }))
    },
    []
  )
  const refreshExercises = useCallback(
    (latestExercises: TopicDraftView['exercises'], revision: number) => {
      setExercises(latestExercises)
      setSaved((current) => ({
        ...current,
        revision,
        exerciseOrder: getLearningTopicExerciseOrder(latestExercises),
      }))
    },
    []
  )
  const applyLatest = useCallback((draft: TopicDraftView) => {
    setContent(draft.content)
    setExercises(draft.exercises)
    setSaved({
      revision: draft.revision,
      content: draft.content,
      exerciseOrder: getLearningTopicExerciseOrder(draft.exercises),
    })
  }, [])
  return {
    content,
    exercises,
    exerciseOrder,
    revision: saved.revision,
    dirty,
    setTitle,
    setDescription,
    setEnglishLevel,
    setMaterials,
    markSaved,
    moveExercise,
    markPublished,
    addCopiedExercise,
    markExerciseRemoved,
    markExerciseRestored,
    refreshExercises,
    applyLatest,
  }
}
