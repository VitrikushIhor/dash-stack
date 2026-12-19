import type { ReviewLearningTopicForModerationQuery } from '../shared/generated'
import { REVIEW_TEST_CONTENT } from './test-review.fixture'

type ReviewedTopic = ReviewLearningTopicForModerationQuery['reviewLearningTopic']
type ReviewedExercise = ReviewedTopic['exercises'][number]

type Mark = { type: string; href?: string }
type TextNode = { type: 'text'; text: string; marks?: Mark[] }

function text(value: string, ...marks: Mark[]): TextNode {
  return marks.length === 0 ? { type: 'text', text: value } : { type: 'text', text: value, marks }
}

function paragraph(...content: object[]): object {
  return { type: 'paragraph', content }
}

export const REVIEW_TOPIC_ID = '41b7e0c2-9a5f-4c3e-8d16-2f7a90c1e5b3'
export const REVIEW_TOPIC_ASSET_ID = 'asset-timeline'

export const REVIEW_EXERCISE_IDS = [
  '8f2c1a9e-4b7d-4e21-9c3a-61d0b2f7a114',
  '5a9d03be-7c21-4f0e-a6b8-2d4c9e1f3a57',
  'e21f7c40-1d9b-4a6e-b3f2-8c5a7d0e9b16',
] as const

/** Materials with every block and mark the console renders (m07), plus an unsafe link. */
export const REVIEW_TOPIC_CONTENT = {
  schemaVersion: 1,
  title: 'Talking about experiences',
  description: 'Present perfect for life experiences.',
  englishLevel: 'B1',
  materials: {
    schemaVersion: 1,
    type: 'doc',
    content: [
      { type: 'heading', level: 1, content: [text('Present perfect: the link to now')] },
      paragraph(
        text('We use the '),
        text('present perfect', { type: 'bold' }),
        text(' when a past action still matters '),
        text('now', { type: 'italic' }),
        text('. See the '),
        text('grammar guide', { type: 'link', href: 'https://example.com/grammar' }),
        text('.')
      ),
      { type: 'heading', level: 2, content: [text('Three common uses')] },
      {
        type: 'orderedList',
        content: [
          {
            type: 'listItem',
            content: [
              paragraph(
                text('Experience: '),
                text('I have visited Kyiv twice.', { type: 'italic' })
              ),
            ],
          },
          {
            type: 'listItem',
            content: [
              paragraph(text('Result: '), text('She has lost her keys.', { type: 'italic' })),
              {
                type: 'bulletList',
                content: [
                  { type: 'listItem', content: [paragraph(text('The keys are still missing.'))] },
                ],
              },
            ],
          },
          { type: 'listItem', content: [paragraph(text('Unfinished time'))] },
        ],
      },
      {
        type: 'blockquote',
        content: [
          paragraph(
            text('If you say '),
            text('when', { type: 'underline' }),
            text(' it happened, switch to the past simple.')
          ),
        ],
      },
      paragraph(
        text('Line one'),
        { type: 'hardBreak' },
        text('Line two '),
        text('do not click', { type: 'link', href: 'javascript:alert(1)' })
      ),
      {
        type: 'figure',
        assetId: REVIEW_TOPIC_ASSET_ID,
        caption: 'Past simple vs present perfect timeline',
      },
    ],
  },
}

const EXERCISE_TITLES = ['Choose the right tense', 'Since or for?', 'Time words matching'] as const

export function reviewedExercises(): ReviewedExercise[] {
  return REVIEW_EXERCISE_IDS.map((testId, index) => ({
    testId,
    versionNumber: 2,
    isRestricted: index === 1,
    content: { ...REVIEW_TEST_CONTENT, title: EXERCISE_TITLES[index] },
  }))
}

export function reviewedTopic(overrides: Partial<ReviewedTopic> = {}): ReviewedTopic {
  return {
    topicId: REVIEW_TOPIC_ID,
    versionNumber: 5,
    visibility: 'UNLISTED',
    isRestricted: false,
    content: REVIEW_TOPIC_CONTENT,
    exercises: reviewedExercises(),
    ...overrides,
  }
}
