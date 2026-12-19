import { describe, expect, it } from 'vitest'
import type { ContentReference } from './content-reference.model'
import {
  reviewNavigation,
  reviewNavigationState,
  type ReviewNavigation,
} from './review-navigation.model'

describe('reviewNavigation', () => {
  it.each<{ name: string; reference: ContentReference; expected: ReviewNavigation }>([
    {
      name: 'a test',
      reference: { kind: 'test', id: 't1' },
      expected: { commands: ['/', 'tests', 't1'], queryParams: {} },
    },
    {
      name: 'a topic',
      reference: { kind: 'topic', id: 'p1' },
      expected: { commands: ['/', 'topics', 'p1'], queryParams: {} },
    },
    {
      name: 'an exercise in a topic',
      reference: { kind: 'topic', id: 'p1', exerciseId: 't1' },
      expected: { commands: ['/', 'topics', 'p1'], queryParams: { exercise: 't1' } },
    },
  ])('should open $name', ({ reference, expected }) => {
    expect(reviewNavigation(reference)).toEqual(expected)
  })
})

describe('reviewNavigationState', () => {
  it.each([
    { name: 'an empty reason', reason: '', expected: {} },
    { name: 'a blank reason', reason: '   ', expected: {} },
    {
      name: 'a reason with spaces around it',
      reason: '  Reported as copied exam material.  ',
      expected: { reviewReason: 'Reported as copied exam material.' },
    },
  ])('should carry $name', ({ reason, expected }) => {
    expect(reviewNavigationState(reason)).toEqual(expected)
  })
})
