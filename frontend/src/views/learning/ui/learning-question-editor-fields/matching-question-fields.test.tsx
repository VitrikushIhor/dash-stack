import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  type LearningQuestion,
  createEmptyMatchingQuestion,
  documentFromText,
} from '../../model/learning-content'
import { MatchingQuestionFields } from './matching-question-fields'

function populatedMatchingQuestion() {
  const question = createEmptyMatchingQuestion()
  return {
    ...question,
    configuration: {
      left: question.configuration.left.map((element, index) => ({
        ...element,
        label: documentFromText(index === 0 ? 'cat' : 'dog'),
      })),
      right: question.configuration.right.map((element, index) => ({
        ...element,
        label: documentFromText(index === 0 ? 'кіт' : 'собака'),
      })),
    },
    solution: {
      pairs: [
        {
          leftId: question.configuration.left[0]!.elementId,
          rightId: question.configuration.right[1]!.elementId,
        },
        {
          leftId: question.configuration.left[1]!.elementId,
          rightId: question.configuration.right[0]!.elementId,
        },
      ],
    },
  }
}

describe('MatchingQuestionFields', () => {
  it('should_keep_pair_assignments_attached_to_element_ids_when_reordered', () => {
    const question = populatedMatchingQuestion()
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(<MatchingQuestionFields question={question} onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Move left item 2 up' }))
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected matching update')
    const reordered = update(question)
    if (reordered.kind !== 'MATCHING')
      throw new Error('Expected matching question')

    expect(
      reordered.configuration.left.map(({ elementId }) => elementId)
    ).toEqual([
      question.configuration.left[1]?.elementId,
      question.configuration.left[0]?.elementId,
    ])
    expect(reordered.solution.pairs).toEqual(question.solution.pairs)
  })

  it('should_remove_pair_assignments_when_an_element_is_removed', () => {
    const question = populatedMatchingQuestion()
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(<MatchingQuestionFields question={question} onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove right item 1' }))
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected matching update')
    const changed = update(question)
    if (changed.kind !== 'MATCHING')
      throw new Error('Expected matching question')

    expect(
      changed.configuration.right.map(({ elementId }) => elementId)
    ).toEqual([question.configuration.right[1]?.elementId])
    expect(changed.solution.pairs).toEqual([
      {
        leftId: question.configuration.left[0]?.elementId,
        rightId: question.configuration.right[1]?.elementId,
      },
    ])
  })

  it('should_add_independent_elements_and_keep_existing_ids', () => {
    const question = populatedMatchingQuestion()
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(<MatchingQuestionFields question={question} onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Add left item' }))
    const addUpdate = onChange.mock.calls[0]?.[0]
    if (!addUpdate) throw new Error('Expected matching update')
    const add = addUpdate(question)
    if (!add || add.kind !== 'MATCHING')
      throw new Error('Expected matching question with an added left item')
    expect(add.configuration.left).toHaveLength(3)
    expect(add.configuration.right).toHaveLength(2)
    expect(add.configuration.left[2]?.elementId).not.toBe(
      add.configuration.right[0]?.elementId
    )
    expect(add.solution.pairs).toEqual(question.solution.pairs)
  })

  it('should_assign_a_right_element_that_matches_the_preferred_placeholder', () => {
    const source = populatedMatchingQuestion()
    const firstRight = source.configuration.right[0]
    if (!firstRight) throw new Error('Expected a right matching element')
    const question = {
      ...source,
      configuration: {
        ...source.configuration,
        right: [
          { ...firstRight, elementId: '__unassigned__' },
          source.configuration.right[1]!,
        ],
      },
      solution: {
        pairs: [
          {
            leftId: source.configuration.left[0]!.elementId,
            rightId: source.configuration.right[1]!.elementId,
          },
        ],
      },
    }
    const onChange =
      vi.fn<(update: (value: LearningQuestion) => LearningQuestion) => void>()
    render(<MatchingQuestionFields question={question} onChange={onChange} />)

    fireEvent.click(
      screen.getByRole('combobox', { name: 'Correct match for left item 2' })
    )
    fireEvent.click(screen.getByRole('option', { name: 'кіт' }))
    const update = onChange.mock.calls[0]?.[0]
    if (!update) throw new Error('Expected matching update')
    const changed = update(question)

    if (changed.kind !== 'MATCHING')
      throw new Error('Expected a matching question')
    expect(changed.solution.pairs).toContainEqual({
      leftId: question.configuration.left[1]?.elementId,
      rightId: '__unassigned__',
    })
  })
})
