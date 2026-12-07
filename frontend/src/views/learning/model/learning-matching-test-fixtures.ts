import type { LearningPlayerContent, LearningResult } from './learning-content'

type PlayerDocument = LearningPlayerContent['groups'][number]['instruction']

export const matchingQuestion = {
  questionId: 'question-1',
  kind: 'MATCHING',
  prompt: {
    schemaVersion: 1,
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Match each item' }],
      },
    ],
  },
  configuration: {
    left: [
      { elementId: 'left-1', label: document('One') },
      { elementId: 'left-2', label: document('Two') },
    ],
    right: [
      { elementId: 'right-1', label: document('First') },
      { elementId: 'right-2', label: document('Second') },
    ],
  },
} satisfies LearningPlayerContent['groups'][number]['questions'][number]

export const matchingPlayerContent = {
  schemaVersion: 1,
  title: 'Matching test',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: '',
      instruction: document(''),
      material: document(''),
      questions: [matchingQuestion],
    },
  ],
} satisfies LearningPlayerContent

export function createMatchingResult(input: {
  attemptId: string
  resultCapability: string | null
  submittedAt: string
  expiresAt: string
}) {
  return {
    ...input,
    content: matchingPlayerContent,
    score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
    questions: [
      {
        questionId: 'question-1',
        kind: 'MATCHING',
        pairs: [
          {
            leftId: 'left-1',
            selectedRightId: 'right-1',
            correctRightId: 'right-1',
            isCorrect: true,
            earnedPoints: 1,
            maxPoints: 1,
          },
          {
            leftId: 'left-2',
            selectedRightId: null,
            correctRightId: 'right-2',
            isCorrect: false,
            earnedPoints: 0,
            maxPoints: 1,
          },
        ],
        earnedPoints: 1,
        maxPoints: 2,
        explanation: null,
      },
    ],
  } satisfies LearningResult
}

function document(text: string): PlayerDocument {
  return {
    schemaVersion: 1,
    type: 'doc',
    content: text
      ? [{ type: 'paragraph', content: [{ type: 'text', text }] }]
      : [],
  }
}
