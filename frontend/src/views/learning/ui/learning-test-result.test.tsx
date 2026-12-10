import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  type LearningResult,
  documentFromText,
} from '../model/learning-content'
import { LearningTestResult } from './learning-test-result'

const document = documentFromText('')

const result = {
  attemptId: 'attempt-1',
  resultCapability: null,
  submittedAt: '2026-12-07T00:00:00.000Z',
  expiresAt: '2026-12-10T00:00:00.000Z',
  score: { earnedPoints: 1, maxPoints: 1, percentage: 100 },
  content: {
    schemaVersion: 1,
    title: 'GAPS result',
    description: '',
    groups: [
      {
        groupId: 'group-1',
        title: '',
        instruction: document,
        material: document,
        questions: [
          {
            questionId: 'question-1',
            kind: 'GAPS',
            prompt: {
              schemaVersion: 1,
              type: 'doc',
              content: [
                {
                  type: 'bulletList',
                  content: [
                    {
                      type: 'listItem',
                      content: [
                        {
                          type: 'paragraph',
                          content: [
                            { type: 'text', text: 'I ' },
                            { type: 'gap', gapId: 'gap-1' },
                            { type: 'text', text: ' can.' },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            configuration: { gaps: [{ gapId: 'gap-1', mode: 'TEXT' }] },
          },
        ],
      },
    ],
  },
  questions: [
    {
      questionId: 'question-1',
      kind: 'GAPS',
      gaps: [
        {
          gapId: 'gap-1',
          mode: 'TEXT',
          text: 'will',
          acceptedAnswers: ['will'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
      ],
      earnedPoints: 1,
      maxPoints: 1,
      explanation: null,
    },
  ],
} satisfies LearningResult

describe('LearningTestResult', () => {
  it('should_keep_gap_list_markers_visible_after_submission', () => {
    render(<LearningTestResult result={result} />)

    expect(screen.getByRole('heading', { level: 4 }).textContent).toContain(
      '- I [Gap 1] can.'
    )
  })

  it('should_show_no_answer_when_a_typed_gap_was_left_blank', () => {
    const [answer] = result.questions
    const blankResult = {
      ...result,
      score: { earnedPoints: 0, maxPoints: 1, percentage: 0 },
      questions: [
        {
          ...answer,
          gaps: [
            {
              ...answer.gaps[0],
              text: '',
              isCorrect: false,
              earnedPoints: 0,
            },
          ],
          earnedPoints: 0,
        },
      ],
    } satisfies LearningResult

    render(<LearningTestResult result={blankResult} />)

    expect(screen.getByText(/Gap 1: No answer · Incorrect/u)).toBeTruthy()
  })
})
