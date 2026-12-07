import type {
  LearningDocument,
  LearningPlayerContent,
  LearningResult,
} from './learning-content'

const emptyDocument: LearningDocument = {
  schemaVersion: 1,
  type: 'doc',
  content: [],
}

export const mixedGapsContent = {
  schemaVersion: 1,
  title: 'Mixed gaps test',
  description: '',
  groups: [
    {
      groupId: 'group-1',
      title: '',
      instruction: emptyDocument,
      material: emptyDocument,
      questions: [
        {
          questionId: 'question-1',
          kind: 'GAPS',
          prompt: {
            schemaVersion: 1,
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'I ' },
                  { type: 'gap', gapId: 'gap-text' },
                  { type: 'text', text: ' and ' },
                  { type: 'gap', gapId: 'gap-select' },
                ],
              },
            ],
          },
          configuration: {
            gaps: [
              { gapId: 'gap-text', mode: 'TEXT' },
              {
                gapId: 'gap-select',
                mode: 'SELECT',
                options: [
                  {
                    optionId: 'option-1',
                    label: {
                      ...emptyDocument,
                      content: [
                        {
                          type: 'paragraph',
                          content: [{ type: 'text', text: 'work' }],
                        },
                      ],
                    },
                  },
                  {
                    optionId: 'option-2',
                    label: {
                      ...emptyDocument,
                      content: [
                        {
                          type: 'paragraph',
                          content: [{ type: 'text', text: 'rest' }],
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  ],
} satisfies LearningPlayerContent

export const mixedGapsResult = {
  attemptId: 'attempt-gaps',
  resultCapability: null,
  submittedAt: '2026-12-07T10:00:00.000Z',
  expiresAt: '2026-12-10T10:00:00.000Z',
  content: mixedGapsContent,
  score: { earnedPoints: 1, maxPoints: 2, percentage: 50 },
  questions: [
    {
      questionId: 'question-1',
      kind: 'GAPS',
      gaps: [
        {
          gapId: 'gap-text',
          mode: 'TEXT',
          text: 'worked',
          acceptedAnswers: ['worked'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
        {
          gapId: 'gap-select',
          mode: 'SELECT',
          selectedOptionId: null,
          correctOptionId: 'option-1',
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

export function createCorrectMixedGapsResult({
  expiresAt,
  resultCapability,
}: {
  expiresAt: string
  resultCapability: string
}): LearningResult {
  return {
    ...mixedGapsResult,
    resultCapability,
    submittedAt: new Date().toISOString(),
    expiresAt,
    score: { earnedPoints: 2, maxPoints: 2, percentage: 100 },
    questions: [
      {
        questionId: 'question-1',
        kind: 'GAPS',
        gaps: [
          {
            gapId: 'gap-text',
            mode: 'TEXT',
            text: 'worked',
            acceptedAnswers: ['worked'],
            isCorrect: true,
            earnedPoints: 1,
            maxPoints: 1,
          },
          {
            gapId: 'gap-select',
            mode: 'SELECT',
            selectedOptionId: 'option-1',
            correctOptionId: 'option-1',
            isCorrect: true,
            earnedPoints: 1,
            maxPoints: 1,
          },
        ],
        earnedPoints: 2,
        maxPoints: 2,
        explanation: null,
      },
    ],
  }
}
