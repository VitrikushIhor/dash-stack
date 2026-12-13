'use client'

import type { Dispatch, SetStateAction } from 'react'
import { Button } from '@/shared/ui/core/button'
import { Input } from '@/shared/ui/core/input'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LearningGroup,
  MAX_LEARNING_GROUPS,
  MAX_LEARNING_QUESTIONS,
  type RequestLearningConfirmation,
  createEmptyGroup,
  createEmptyQuestion,
  documentFromText,
  duplicateGroup,
  duplicateQuestion,
  moveLearningItem,
  textFromDocument,
} from '@/entities/learning'
import { LearningQuestionEditor } from './learning-question-editor'

export function LearningGroupsEditor({
  groups,
  onChange: setGroups,
  requestConfirmation,
}: {
  groups: LearningGroup[]
  onChange: Dispatch<SetStateAction<LearningGroup[]>>
  requestConfirmation: RequestLearningConfirmation
}) {
  const updateGroup = (
    groupIndex: number,
    update: (group: LearningGroup) => LearningGroup
  ) =>
    setGroups((current) =>
      current.map((group, index) =>
        index === groupIndex ? update(group) : group
      )
    )
  const questionCount = groups.reduce(
    (total, group) => total + group.questions.length,
    0
  )
  return (
    <>
      {groups.map((group, groupIndex) => (
        <section
          key={group.groupId}
          className='space-y-5 rounded-xl border p-5'
        >
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <h2 className='text-xl font-semibold'>Group {groupIndex + 1}</h2>
            <div className='flex flex-wrap gap-2'>
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={groupIndex === 0}
                onClick={() =>
                  setGroups((current) =>
                    moveLearningItem(current, groupIndex, groupIndex - 1)
                  )
                }
              >
                Move group up
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={groupIndex === groups.length - 1}
                onClick={() =>
                  setGroups((current) =>
                    moveLearningItem(current, groupIndex, groupIndex + 1)
                  )
                }
              >
                Move group down
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={
                  groups.length >= MAX_LEARNING_GROUPS ||
                  questionCount + group.questions.length >
                    MAX_LEARNING_QUESTIONS
                }
                onClick={() =>
                  setGroups((current) => [
                    ...current.slice(0, groupIndex + 1),
                    duplicateGroup(group),
                    ...current.slice(groupIndex + 1),
                  ])
                }
              >
                Duplicate group
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={() => {
                  const populated =
                    group.questions.length > 0 ||
                    Boolean(group.title.trim()) ||
                    Boolean(
                      textFromDocument(group.instruction) ||
                      textFromDocument(group.material)
                    )
                  const remove = () =>
                    setGroups((current) =>
                      current.filter(
                        (candidate) => candidate.groupId !== group.groupId
                      )
                    )
                  if (!populated) {
                    remove()
                    return
                  }
                  requestConfirmation({
                    action: 'remove-group',
                    title: 'Remove group',
                    description: `Delete this group and its ${group.questions.length} question(s)? Its shared text and questions will be removed from the local draft. Continue?`,
                    onConfirm: remove,
                  })
                }}
              >
                Remove group
              </Button>
              <Button
                type='button'
                variant='outline'
                disabled={questionCount >= MAX_LEARNING_QUESTIONS}
                onClick={() =>
                  updateGroup(groupIndex, (current) => ({
                    ...current,
                    questions: [...current.questions, createEmptyQuestion()],
                  }))
                }
              >
                Add question
              </Button>
            </div>
          </div>
          <label className='block space-y-1.5 text-sm font-medium'>
            Group title
            <Input
              value={group.title}
              onChange={(event) =>
                updateGroup(groupIndex, (current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
            />
          </label>
          <label className='block space-y-1.5 text-sm font-medium'>
            Shared instruction
            <Textarea
              value={textFromDocument(group.instruction)}
              onChange={(event) =>
                updateGroup(groupIndex, (current) => ({
                  ...current,
                  instruction: documentFromText(event.target.value),
                }))
              }
              rows={2}
            />
          </label>
          <label className='block space-y-1.5 text-sm font-medium'>
            Shared text / material
            <Textarea
              value={textFromDocument(group.material)}
              onChange={(event) =>
                updateGroup(groupIndex, (current) => ({
                  ...current,
                  material: documentFromText(event.target.value),
                }))
              }
              rows={3}
            />
          </label>
          {group.questions.map((question, questionIndex) => (
            <LearningQuestionEditor
              key={question.questionId}
              question={question}
              index={questionIndex}
              count={group.questions.length}
              canDuplicate={questionCount < MAX_LEARNING_QUESTIONS}
              requestConfirmation={requestConfirmation}
              onChange={(update) =>
                updateGroup(groupIndex, (current) => ({
                  ...current,
                  questions: current.questions.map((candidate) =>
                    candidate.questionId === question.questionId
                      ? update(candidate)
                      : candidate
                  ),
                }))
              }
              onMove={(to) =>
                updateGroup(groupIndex, (current) => ({
                  ...current,
                  questions: moveLearningItem(
                    current.questions,
                    questionIndex,
                    to
                  ),
                }))
              }
              onDuplicate={() =>
                updateGroup(groupIndex, (current) => ({
                  ...current,
                  questions: [
                    ...current.questions.slice(0, questionIndex + 1),
                    duplicateQuestion(question),
                    ...current.questions.slice(questionIndex + 1),
                  ],
                }))
              }
              onRemove={() =>
                setGroups((current) =>
                  current.map((candidate) =>
                    candidate.groupId === group.groupId
                      ? {
                          ...candidate,
                          questions: candidate.questions.filter(
                            (item) => item.questionId !== question.questionId
                          ),
                        }
                      : candidate
                  )
                )
              }
            />
          ))}
        </section>
      ))}
      <Button
        type='button'
        variant='outline'
        disabled={
          groups.length >= MAX_LEARNING_GROUPS ||
          questionCount >= MAX_LEARNING_QUESTIONS
        }
        onClick={() => setGroups((current) => [...current, createEmptyGroup()])}
      >
        Add group
      </Button>
    </>
  )
}
