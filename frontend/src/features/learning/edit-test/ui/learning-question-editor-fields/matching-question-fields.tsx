'use client'

import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { Button } from '@/shared/ui/core/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import {
  LearningFormattedLabel,
  type LearningQuestion,
  MATCHING_LIMITS,
  MATCHING_SIDE,
  QUESTION_KIND,
  assignMatchingPair,
  createEmptyMatchingElement,
  createPlaceholderValue,
  moveLearningItem,
  removeMatchingElement,
  updateMatchingSide,
  visibleTextFromDocument,
} from '@/entities/learning'
import { LearningLabelEditor } from './learning-label-editor'

type MatchingQuestion = Extract<
  LearningQuestion,
  { kind: typeof QUESTION_KIND.MATCHING }
>
type MatchingSide = (typeof MATCHING_SIDE)[keyof typeof MATCHING_SIDE]
type MatchingElement = MatchingQuestion['configuration']['left'][number]
type QuestionChange = (
  update: (question: LearningQuestion) => LearningQuestion
) => void

const UNASSIGNED_MATCH_VALUE = '__unassigned__'

const SIDE_LABELS = {
  [MATCHING_SIDE.LEFT]: { title: 'Left items', item: 'Left' },
  [MATCHING_SIDE.RIGHT]: { title: 'Right items', item: 'Right' },
} as const satisfies Record<MatchingSide, { title: string; item: string }>

function changeMatching(
  onChange: QuestionChange,
  update: (question: MatchingQuestion) => MatchingQuestion
) {
  onChange((current) =>
    current.kind === QUESTION_KIND.MATCHING ? update(current) : current
  )
}

export function MatchingQuestionFields({
  question,
  onChange,
}: {
  question: MatchingQuestion
  onChange: QuestionChange
}) {
  return (
    <fieldset className='space-y-5'>
      <legend className='text-sm font-medium'>
        Matching pairs. Add text to both sides and connect each left item to one
        right item. The learner sees the right side shuffled.
      </legend>
      <div className='grid gap-5 md:grid-cols-3'>
        <MatchingSideFields
          side={MATCHING_SIDE.LEFT}
          elements={question.configuration.left}
          onChange={onChange}
        />
        <MatchingSideFields
          side={MATCHING_SIDE.RIGHT}
          elements={question.configuration.right}
          onChange={onChange}
        />
        <MatchingPairFields question={question} onChange={onChange} />
      </div>
    </fieldset>
  )
}

function MatchingSideFields({
  side,
  elements,
  onChange,
}: {
  side: MatchingSide
  elements: MatchingElement[]
  onChange: QuestionChange
}) {
  const updateSide = (
    update: (elements: MatchingElement[]) => MatchingElement[]
  ) =>
    changeMatching(onChange, (current) =>
      updateMatchingSide(current, side, update)
    )
  const move = (from: number, to: number) =>
    updateSide((current) => moveLearningItem(current, from, to))
  return (
    <section className='space-y-2'>
      <h4 className='font-medium'>{SIDE_LABELS[side].title}</h4>
      {elements.map((element, index) => (
        <div
          key={element.elementId}
          className='flex flex-wrap items-center gap-2'
        >
          <LearningLabelEditor
            ariaLabel={`${SIDE_LABELS[side].item} item ${index + 1}`}
            label={element.label}
            onChange={(label) =>
              updateSide((current) =>
                current.map((candidate) =>
                  candidate.elementId === element.elementId
                    ? { ...candidate, label }
                    : candidate
                )
              )
            }
          />
          <Button
            className='size-8 p-0'
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Move ${side} item ${index + 1} up`}
            disabled={index === 0}
            onClick={() => move(index, index - 1)}
          >
            <ArrowUp className='size-4' aria-hidden='true' />
          </Button>
          <Button
            className='size-8 p-0'
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Move ${side} item ${index + 1} down`}
            disabled={index === elements.length - 1}
            onClick={() => move(index, index + 1)}
          >
            <ArrowDown className='size-4' aria-hidden='true' />
          </Button>
          <Button
            className='border-destructive/40 text-destructive hover:text-destructive size-8 p-0'
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Remove ${side} item ${index + 1}`}
            onClick={() =>
              changeMatching(onChange, (current) =>
                removeMatchingElement(current, side, element.elementId)
              )
            }
          >
            <X className='size-4' aria-hidden='true' />
          </Button>
        </div>
      ))}
      <Button
        type='button'
        size='sm'
        variant='outline'
        disabled={elements.length >= MATCHING_LIMITS.MAX_PAIRS}
        onClick={() =>
          updateSide((current) => [...current, createEmptyMatchingElement()])
        }
      >
        Add {side} item
      </Button>
    </section>
  )
}

function MatchingPairFields({
  question,
  onChange,
}: {
  question: MatchingQuestion
  onChange: QuestionChange
}) {
  const { left, right } = question.configuration
  const unassignedValue = createPlaceholderValue(
    right.map(({ elementId }) => elementId),
    UNASSIGNED_MATCH_VALUE
  )
  const rightIdsByLeftId = new Map(
    question.solution.pairs.map((pair) => [pair.leftId, pair.rightId])
  )
  return (
    <section className='space-y-3'>
      <h4 className='font-medium'>Correct pairs</h4>
      {left.map((leftElement, index) => {
        const currentRightId = rightIdsByLeftId.get(leftElement.elementId)
        const takenElsewhere = new Set(
          question.solution.pairs
            .filter((pair) => pair.leftId !== leftElement.elementId)
            .map((pair) => pair.rightId)
        )
        return (
          <div
            key={leftElement.elementId}
            className='grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center'
          >
            <p className='text-sm'>
              {index + 1}.{' '}
              <LabelOrFallback
                label={leftElement.label}
                fallback='Empty left item'
              />
            </p>
            <Select
              value={currentRightId ?? unassignedValue}
              onValueChange={(rightId) =>
                changeMatching(onChange, (current) =>
                  assignMatchingPair(
                    current,
                    leftElement.elementId,
                    rightId === unassignedValue ? null : rightId
                  )
                )
              }
            >
              <SelectTrigger
                aria-label={`Correct match for left item ${index + 1}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={unassignedValue}>Unassigned</SelectItem>
                {right.map((rightElement) => (
                  <SelectItem
                    key={rightElement.elementId}
                    value={rightElement.elementId}
                    disabled={takenElsewhere.has(rightElement.elementId)}
                  >
                    <LabelOrFallback
                      label={rightElement.label}
                      fallback='Empty right item'
                    />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )
      })}
    </section>
  )
}

function LabelOrFallback({
  label,
  fallback,
}: {
  label: MatchingElement['label']
  fallback: string
}) {
  return visibleTextFromDocument(label).trim() ? (
    <LearningFormattedLabel label={label} />
  ) : (
    fallback
  )
}
