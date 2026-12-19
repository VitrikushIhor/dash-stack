import type { ReviewLearningTestForModerationQuery } from '../shared/generated'

type ReviewedTest = ReviewLearningTestForModerationQuery['reviewLearningTest']

type TextNode = { type: 'text'; text: string; marks?: { type: string }[] }

function text(value: string, marks: string[] = []): TextNode {
  return marks.length === 0
    ? { type: 'text', text: value }
    : { type: 'text', text: value, marks: marks.map((type) => ({ type })) }
}

function doc(...paragraphs: TextNode[][]): object {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: paragraphs.map((content) => ({ type: 'paragraph', content })),
  }
}

function plain(value: string): object {
  return doc([text(value)])
}

const EMPTY_DOC = { schemaVersion: 1, type: 'doc', content: [] }

export const REVIEW_TEST_ID = '8f2c1a9e-4b7d-4e21-9c3a-61d0b2f7a114'

/** A published test with every question type, as `reviewLearningTest.content` returns it (m04). */
export const REVIEW_TEST_CONTENT = {
  schemaVersion: 1,
  title: 'Present perfect vs past simple',
  description: 'Choose the right tense in everyday situations.',
  groups: [
    {
      groupId: 'group-1',
      title: 'Choose the tense',
      instruction: plain('Read the dialogue, then answer questions 1–2.'),
      material: doc(
        [text('Anna:', ['bold']), text(' Have you ever been to London?')],
        [text('Tom:', ['bold']), text(' Yes, I went there last spring.')]
      ),
      questions: [
        {
          questionId: 'q1',
          kind: 'SINGLE_CHOICE',
          prompt: plain('She ___ to London three times this year.'),
          options: [
            { optionId: 'q1-a', label: plain('went') },
            { optionId: 'q1-b', label: plain('has been') },
            { optionId: 'q1-c', label: plain('was going') },
          ],
          solution: { correctOptionId: 'q1-b' },
          explanation: plain('“This year” is unfinished time, so we use the present perfect.'),
        },
        {
          questionId: 'q2',
          kind: 'MULTIPLE_CHOICE',
          prompt: plain('Which sentences are correct?'),
          configuration: {
            options: [
              { optionId: 'q2-a', label: plain('I have lived here since 2019.') },
              { optionId: 'q2-b', label: plain('I have seen him yesterday.') },
              { optionId: 'q2-c', label: plain('She finished the report an hour ago.') },
            ],
          },
          solution: { correctOptionIds: ['q2-a', 'q2-c'] },
          explanation: EMPTY_DOC,
        },
      ],
    },
    {
      groupId: 'group-2',
      title: 'Write and match',
      instruction: EMPTY_DOC,
      material: EMPTY_DOC,
      questions: [
        {
          questionId: 'q3',
          kind: 'TEXT',
          prompt: doc([
            text('Write the past participle of '),
            text('write', ['italic']),
            text('.'),
          ]),
          configuration: {},
          solution: { acceptedAnswers: ['written'] },
          explanation: plain('Write is irregular: write – wrote – written.'),
        },
        {
          questionId: 'q4',
          kind: 'GAPS',
          prompt: {
            schemaVersion: 1,
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  text('Hi Tom! I '),
                  { type: 'gap', gapId: 'gap-a' },
                  text(' you for ages. We '),
                  { type: 'gap', gapId: 'gap-b' },
                  text(' last summer.'),
                ],
              },
            ],
          },
          configuration: {
            gaps: [
              { gapId: 'gap-a', mode: 'TEXT' },
              {
                gapId: 'gap-b',
                mode: 'SELECT',
                options: [
                  { optionId: 'gap-b-1', label: plain('met') },
                  { optionId: 'gap-b-2', label: plain('have met') },
                ],
              },
            ],
          },
          solution: {
            gaps: [
              { gapId: 'gap-a', mode: 'TEXT', acceptedAnswers: ['haven’t seen', 'have not seen'] },
              { gapId: 'gap-b', mode: 'SELECT', correctOptionId: 'gap-b-1' },
            ],
          },
          explanation: EMPTY_DOC,
        },
        {
          questionId: 'q5',
          kind: 'MATCHING',
          prompt: plain('Match each time expression to the tense.'),
          configuration: {
            left: [
              { elementId: 'l1', label: plain('since 2019') },
              { elementId: 'l2', label: plain('last Monday') },
            ],
            right: [
              { elementId: 'r1', label: plain('Present perfect') },
              { elementId: 'r2', label: plain('Past simple') },
            ],
          },
          solution: {
            pairs: [
              { leftId: 'l1', rightId: 'r1' },
              { leftId: 'l2', rightId: 'r2' },
            ],
          },
          explanation: EMPTY_DOC,
        },
      ],
    },
  ],
}

export function reviewedTest(overrides: Partial<ReviewedTest> = {}): ReviewedTest {
  return {
    testId: REVIEW_TEST_ID,
    versionNumber: 3,
    visibility: 'PUBLIC',
    isRestricted: false,
    content: REVIEW_TEST_CONTENT,
    ...overrides,
  }
}
