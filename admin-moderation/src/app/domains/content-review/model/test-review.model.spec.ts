import { describe, expect, it } from 'vitest'
import { REVIEW_TEST_CONTENT, reviewedTest } from '../../../testing'
import { lineagePreviewLink, purgeTargetLink } from './review-actions.model'
import { readReviewReason } from './review-navigation.model'
import { testContentSchema, type GapsQuestion, type TestContent } from './test-content.schema'
import { gapRows, numberGroups, questionCount, toTestReview } from './test-review.model'

function parsedContent(): TestContent {
  return testContentSchema.parse(REVIEW_TEST_CONTENT)
}

describe('toTestReview', () => {
  it('should accept published content with all five question types', () => {
    const review = toTestReview(reviewedTest())

    expect(review?.content.groups.flatMap((group) => group.questions.map((q) => q.kind))).toEqual([
      'SINGLE_CHOICE',
      'MULTIPLE_CHOICE',
      'TEXT',
      'GAPS',
      'MATCHING',
    ])
  })

  it.each([
    ['an unknown node type', { type: 'heading', content: [] }],
    [
      'an unknown mark',
      { type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link' }] }] },
    ],
    ['raw HTML fields', { type: 'paragraph', content: [], html: '<b>x</b>' }],
  ])('should reject a document with %s', (_case, block) => {
    const content = structuredClone(REVIEW_TEST_CONTENT)
    const group = content.groups[0]
    if (group === undefined) throw new Error('fixture has no group')
    group.instruction = { schemaVersion: 1, type: 'doc', content: [block] }

    expect(toTestReview(reviewedTest({ content }))).toBeNull()
  })

  it('should reject an unknown visibility', () => {
    expect(toTestReview(reviewedTest({ visibility: 'SECRET' as never }))).toBeNull()
  })
})

describe('test content helpers', () => {
  it('should number questions across groups and count them', () => {
    const groups = numberGroups(parsedContent())

    expect(groups.map((group) => group.questions.map(({ number }) => number))).toEqual([
      [1, 2],
      [3, 4, 5],
    ])
    expect(questionCount(parsedContent())).toBe(5)
  })

  it('should list gaps in prompt order even when the configuration order differs', () => {
    const question = parsedContent().groups[1]?.questions[1] as GapsQuestion
    const reordered: GapsQuestion = {
      ...question,
      configuration: { gaps: [...question.configuration.gaps].reverse() },
    }

    expect(gapRows(reordered).map(({ key, number, mode }) => [key, number, mode])).toEqual([
      ['gap-a', 1, 'TEXT'],
      ['gap-b', 2, 'SELECT'],
    ])
  })
})

describe('readReviewReason', () => {
  it.each([
    [{ reviewReason: '  Reported content  ' }, 'Reported content'],
    [{ reviewReason: '   ' }, null],
    [{ reviewReason: 42 }, null],
    [undefined, null],
  ])('should read %j as %j', (state, expected) => {
    expect(readReviewReason(state)).toBe(expected)
  })
})

describe('review action links', () => {
  it('should link to the lineage preview of the test', () => {
    expect(lineagePreviewLink('t-1')).toEqual({
      commands: ['/tests', 't-1', 'lineage'],
      queryParams: {},
    })
  })

  it('should prefill the deletion target through query parameters', () => {
    expect(purgeTargetLink('test', 't-1')).toEqual({
      commands: ['/deletion'],
      queryParams: { kind: 'test', targetId: 't-1' },
    })
  })
})
