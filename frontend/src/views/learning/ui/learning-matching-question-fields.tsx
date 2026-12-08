'use client'

import { Button } from '@/shared/ui/core/button'
import { Textarea } from '@/shared/ui/core/textarea'
import {
  type LearningMatchingQuestion,
  type LearningQuestion,
  documentFromText,
  textFromDocument,
} from '../model/learning-content'
import { moveLearningItem } from '../model/move-learning-item'

type MatchingSide = 'left' | 'right'

export function LearningMatchingQuestionFields({
  question,
  onChange,
}: {
  question: LearningMatchingQuestion
  onChange: (update: (question: LearningQuestion) => LearningQuestion) => void
}) {
  const updateSide = (
    side: MatchingSide,
    update: (
      elements: LearningMatchingQuestion['configuration']['left']
    ) => LearningMatchingQuestion['configuration']['left']
  ) =>
    onChange((current) =>
      current.kind === 'MATCHING'
        ? {
            ...current,
            configuration: {
              ...current.configuration,
              [side]: update(current.configuration[side]),
            },
          }
        : current
    )

  const updateElementLabel = (
    side: MatchingSide,
    elementId: string,
    value: string
  ) =>
    updateSide(side, (elements) =>
      elements.map((element) =>
        element.elementId === elementId
          ? { ...element, label: documentFromText(value) }
          : element
      )
    )

  const addElement = (side: MatchingSide) =>
    updateSide(side, (elements) =>
      elements.length >= 20
        ? elements
        : [
            ...elements,
            { elementId: crypto.randomUUID(), label: documentFromText('') },
          ]
    )

  const removeElement = (side: MatchingSide, elementId: string) => {
    onChange((current) => {
      if (current.kind !== 'MATCHING') return current
      return {
        ...current,
        configuration: {
          ...current.configuration,
          [side]: current.configuration[side].filter(
            (element) => element.elementId !== elementId
          ),
        },
        solution: {
          pairs: current.solution.pairs.filter((pair) =>
            side === 'left'
              ? pair.leftId !== elementId
              : pair.rightId !== elementId
          ),
        },
      }
    })
  }

  const setPair = (leftId: string, rightId: string) =>
    onChange((current) => {
      if (current.kind !== 'MATCHING') return current
      const pairs = current.solution.pairs.filter(
        (pair) => pair.leftId !== leftId && pair.rightId !== rightId
      )
      return {
        ...current,
        solution: {
          pairs: rightId ? [...pairs, { leftId, rightId }] : pairs,
        },
      }
    })

  const renderSide = (side: MatchingSide) => {
    const elements = question.configuration[side]
    const sideName = side === 'left' ? 'left' : 'right'
    return (
      <fieldset className='min-w-64 flex-1 space-y-3 rounded-md border p-3'>
        <legend className='px-1 font-medium capitalize'>
          {sideName} items
        </legend>
        {elements.map((element, index) => (
          <div className='flex items-start gap-2' key={element.elementId}>
            <Textarea
              aria-label={`${sideName === 'left' ? 'Left' : 'Right'} item ${index + 1}`}
              rows={2}
              value={textFromDocument(element.label)}
              onChange={(event) =>
                updateElementLabel(side, element.elementId, event.target.value)
              }
            />
            <div className='flex flex-col gap-1'>
              <Button
                type='button'
                size='sm'
                variant='outline'
                aria-label={`Move ${sideName} item ${index + 1} up`}
                disabled={index === 0}
                onClick={() =>
                  updateSide(side, (currentElements) =>
                    moveLearningItem(currentElements, index, index - 1)
                  )
                }
              >
                ↑
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                aria-label={`Move ${sideName} item ${index + 1} down`}
                disabled={index === elements.length - 1}
                onClick={() =>
                  updateSide(side, (currentElements) =>
                    moveLearningItem(currentElements, index, index + 1)
                  )
                }
              >
                ↓
              </Button>
              <Button
                type='button'
                size='sm'
                variant='ghost'
                aria-label={`Remove ${sideName} item ${index + 1}`}
                onClick={() => removeElement(side, element.elementId)}
              >
                ×
              </Button>
            </div>
          </div>
        ))}
        <Button
          type='button'
          size='sm'
          variant='outline'
          aria-label={`Add ${sideName} item`}
          disabled={elements.length >= 20}
          onClick={() => addElement(side)}
        >
          Add {sideName} item
        </Button>
      </fieldset>
    )
  }

  const pairedRightIds = new Set(
    question.solution.pairs.map(({ rightId }) => rightId)
  )

  return (
    <section className='space-y-4 rounded-md border p-4'>
      <h4 className='font-medium'>Matching pairs</h4>
      <p className='text-muted-foreground text-sm'>
        Add one-to-one pairs. Pair order follows the left item order.
      </p>
      <div className='flex flex-wrap gap-4'>
        {renderSide('left')}
        {renderSide('right')}
      </div>
      <fieldset className='space-y-2'>
        <legend className='font-medium'>Correct matches</legend>
        {question.configuration.left.map((left, index) => {
          const selectedRightId =
            question.solution.pairs.find(
              (pair) => pair.leftId === left.elementId
            )?.rightId ?? ''
          return (
            <label
              className='flex flex-wrap items-center gap-3 text-sm'
              key={left.elementId}
            >
              <span className='min-w-32'>Left item {index + 1}</span>
              <select
                aria-label={`Match left item ${index + 1}`}
                className='border-input bg-background h-9 min-w-48 rounded-md border px-2'
                value={selectedRightId}
                onChange={(event) =>
                  setPair(left.elementId, event.target.value)
                }
              >
                <option value=''>Choose a right item</option>
                {question.configuration.right.map((right, rightIndex) => (
                  <option
                    key={right.elementId}
                    value={right.elementId}
                    disabled={
                      pairedRightIds.has(right.elementId) &&
                      selectedRightId !== right.elementId
                    }
                  >
                    Right item {rightIndex + 1}:{' '}
                    {textFromDocument(right.label) || '(blank)'}
                  </option>
                ))}
              </select>
            </label>
          )
        })}
      </fieldset>
    </section>
  )
}
