import { describe, expect, it } from 'vitest'
import {
  readMatchingAnswerValues,
  toMatchingAnswerPairs,
  updateMatchingAnswer,
} from './learning-matching-answer'

describe('Learning MATCHING answer values', () => {
  it('should_keep_each_right_element_assigned_to_at_most_one_left_element', () => {
    const first = updateMatchingAnswer({}, 'left-1', 'right-1')
    const duplicate = updateMatchingAnswer(first, 'left-2', 'right-1')
    expect(duplicate).toEqual({ 'left-1': 'right-1' })

    expect(updateMatchingAnswer(duplicate, 'left-1', null)).toEqual({})
  })

  it('should_serialize_partial_pairs_in_configured_left_order', () => {
    expect(
      toMatchingAnswerPairs(['left-1', 'left-2'], {
        'left-2': 'right-2',
        'left-1': 'right-1',
      })
    ).toEqual([
      { leftId: 'left-1', rightId: 'right-1' },
      { leftId: 'left-2', rightId: 'right-2' },
    ])
    expect(
      toMatchingAnswerPairs(['left-1', 'left-2'], { 'left-2': 'right-2' })
    ).toEqual([{ leftId: 'left-2', rightId: 'right-2' }])
  })

  it('should_read_only_string_pairs_from_the_matching_answer_slot', () => {
    expect(
      readMatchingAnswerValues(
        {
          'question-1': { 'left-1': 'right-1' },
          'question-2': 'text answer',
        },
        'question-1'
      )
    ).toEqual({ 'left-1': 'right-1' })
    expect(
      readMatchingAnswerValues({ 'question-2': 'text' }, 'question-2')
    ).toEqual({})
  })
})
