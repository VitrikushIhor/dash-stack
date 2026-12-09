'use client'

import { Button } from '@/shared/ui/core/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/core/select'
import {
  type LearningQuestion,
  documentFromText,
  textFromDocument,
} from '../../model/learning-content'
import { createMatchingPlaceholderValue } from '../../model/learning-matching-options'
import { removeMatchingElement } from '../../model/learning-question-editing'
import { moveLearningItem } from '../../model/move-learning-item'
import { LearningFormattedLabel } from '../learning-label'
import { LearningLabelEditor } from './learning-label-editor'

type MatchingQuestion = Extract<LearningQuestion, { kind: 'MATCHING' }>
type MatchingSide = 'left' | 'right'
type MatchingElement = MatchingQuestion['configuration']['left'][number]

const UNASSIGNED_MATCHING_PAIR = '__unassigned__'

export function MatchingQuestionFields({
  question,
  onChange,
}: {
  question: MatchingQuestion
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  return (
    <fieldset className='space-y-5'>
      <legend className='text-sm font-medium'>
        Matching pairs. Add text to both sides and connect each left item to one
        right item. The learner sees the right side shuffled.
      </legend>
      <MatchingSideFields
        side='left'
        elements={question.configuration.left}
        onChange={onChange}
      />
      <MatchingSideFields
        side='right'
        elements={question.configuration.right}
        onChange={onChange}
      />
      <MatchingPairFields question={question} onChange={onChange} />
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
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  const title = side === 'left' ? 'Left items' : 'Right items'
  return (
    <section className='space-y-2'>
      <h4 className='font-medium'>{title}</h4>
      {elements.map((element, index) => (
        <div
          key={element.elementId}
          className='flex flex-wrap items-center gap-2'
        >
          <LearningLabelEditor
            ariaLabel={`${side === 'left' ? 'Left' : 'Right'} item ${index + 1}`}
            label={element.label}
            onChange={(label) =>
              onChange((current) =>
                current.kind === 'MATCHING'
                  ? {
                      ...current,
                      configuration: {
                        ...current.configuration,
                        [side]: current.configuration[side].map((candidate) =>
                          candidate.elementId === element.elementId
                            ? {
                                ...candidate,
                                label,
                              }
                            : candidate
                        ),
                      },
                    }
                  : current
              )
            }
          />
          <Button
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Move ${side} item ${index + 1} up`}
            disabled={index === 0}
            onClick={() =>
              onChange((current) =>
                current.kind === 'MATCHING'
                  ? {
                      ...current,
                      configuration: {
                        ...current.configuration,
                        [side]: moveLearningItem(
                          current.configuration[side],
                          index,
                          index - 1
                        ),
                      },
                    }
                  : current
              )
            }
          >
            Move up
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            aria-label={`Move ${side} item ${index + 1} down`}
            disabled={index === elements.length - 1}
            onClick={() =>
              onChange((current) =>
                current.kind === 'MATCHING'
                  ? {
                      ...current,
                      configuration: {
                        ...current.configuration,
                        [side]: moveLearningItem(
                          current.configuration[side],
                          index,
                          index + 1
                        ),
                      },
                    }
                  : current
              )
            }
          >
            Move down
          </Button>
          <Button
            type='button'
            size='sm'
            variant='ghost'
            aria-label={`Remove ${side} item ${index + 1}`}
            onClick={() =>
              onChange((current) =>
                current.kind === 'MATCHING'
                  ? removeMatchingElement(current, side, element.elementId)
                  : current
              )
            }
          >
            Remove
          </Button>
        </div>
      ))}
      <Button
        type='button'
        size='sm'
        variant='outline'
        disabled={elements.length >= 20}
        onClick={() =>
          onChange((current) =>
            current.kind === 'MATCHING'
              ? {
                  ...current,
                  configuration: {
                    ...current.configuration,
                    [side]: [
                      ...current.configuration[side],
                      {
                        elementId: crypto.randomUUID(),
                        label: documentFromText(''),
                      },
                    ],
                  },
                }
              : current
          )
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
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  const unassignedValue = createMatchingPlaceholderValue(
    question.configuration.right.map(({ elementId }) => elementId),
    UNASSIGNED_MATCHING_PAIR
  )
  return (
    <section className='space-y-3'>
      <h4 className='font-medium'>Correct pairs</h4>
      {question.configuration.left.map((leftElement, index) => {
        const currentPair = question.solution.pairs.find(
          (pair) => pair.leftId === leftElement.elementId
        )
        const assignedElsewhere = new Set(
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
              {textFromDocument(leftElement.label) ? (
                <LearningFormattedLabel label={leftElement.label} />
              ) : (
                'Empty left item'
              )}
            </p>
            <Select
              value={currentPair?.rightId ?? unassignedValue}
              onValueChange={(rightId) =>
                onChange((current) => {
                  if (current.kind !== 'MATCHING') return current
                  if (
                    rightId !== unassignedValue &&
                    current.solution.pairs.some(
                      (pair) =>
                        pair.leftId !== leftElement.elementId &&
                        pair.rightId === rightId
                    )
                  )
                    return current
                  const pairs = current.solution.pairs.filter(
                    (pair) => pair.leftId !== leftElement.elementId
                  )
                  if (rightId !== unassignedValue)
                    pairs.push({ leftId: leftElement.elementId, rightId })
                  return { ...current, solution: { pairs } }
                })
              }
            >
              <SelectTrigger
                aria-label={`Correct match for left item ${index + 1}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={unassignedValue}>Unassigned</SelectItem>
                {question.configuration.right.map((rightElement) => (
                  <SelectItem
                    key={rightElement.elementId}
                    value={rightElement.elementId}
                    disabled={
                      assignedElsewhere.has(rightElement.elementId) &&
                      currentPair?.rightId !== rightElement.elementId
                    }
                  >
                    <LearningFormattedLabel label={rightElement.label} />
                    {!textFromDocument(rightElement.label) &&
                      'Empty right item'}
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
