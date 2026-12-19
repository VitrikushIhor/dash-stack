import { describe, expect, it } from 'vitest'
import {
  REVIEW_EXERCISE_IDS,
  REVIEW_TOPIC_CONTENT,
  reviewedExercises,
  reviewedTopic,
} from '../../../testing'
import { highlightedExercise, toTopicReview } from './topic-review.model'

describe('toTopicReview', () => {
  it('should validate the topic and number its exercises from 1', () => {
    const review = toTopicReview(reviewedTopic())

    expect(review?.content.title).toBe('Talking about experiences')
    expect(review?.exercises.map(({ number, testId }) => [number, testId])).toEqual(
      REVIEW_EXERCISE_IDS.map((testId, index) => [index + 1, testId])
    )
    expect(review?.exercises[1]?.isRestricted).toBe(true)
  })

  it.each([
    ['an unknown block type', { type: 'image', src: 'https://example.com/x.png' }],
    ['raw HTML in a block', { type: 'html', value: '<script>alert(1)</script>' }],
    ['a heading level 4', { type: 'heading', level: 4, content: [] }],
  ])('should reject materials with %s', (_case, block) => {
    const content = {
      ...REVIEW_TOPIC_CONTENT,
      materials: { schemaVersion: 1, type: 'doc', content: [block] },
    }

    expect(toTopicReview(reviewedTopic({ content }))).toBeNull()
  })

  it('should reject the whole review when one exercise fails the test schema', () => {
    const [first, second] = reviewedExercises()

    expect(
      toTopicReview(reviewedTopic({ exercises: [first!, { ...second!, content: {} }] }))
    ).toBeNull()
  })

  it('should reject an unknown visibility', () => {
    expect(toTopicReview({ ...reviewedTopic(), visibility: 'SECRET' })).toBeNull()
  })
})

describe('highlightedExercise', () => {
  const exercises = toTopicReview(reviewedTopic())?.exercises ?? []

  it('should find the exercise from the link', () => {
    expect(highlightedExercise(exercises, REVIEW_EXERCISE_IDS[2])?.number).toBe(3)
  })

  it.each([undefined, 'unknown-test'])('should return null for %s', (testId) => {
    expect(highlightedExercise(exercises, testId)).toBeNull()
  })
})
