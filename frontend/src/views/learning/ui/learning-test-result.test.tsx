import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  type LearningResult,
  documentFromText,
} from '../model/learning-content'
import {
  GAP_MODE,
  INLINE_MARK,
  QUESTION_KIND,
} from '../model/learning-question-constants'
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
  it('should_render_inline_marks_in_choice_answer_feedback', () => {
    const markedLabel = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [
            {
              type: 'text' as const,
              text: 'Choice',
              marks: [{ type: INLINE_MARK.BOLD }],
            },
          ],
        },
      ],
    }
    const choiceResult: LearningResult = {
      ...result,
      content: {
        ...result.content,
        title: 'Choice result',
        groups: [
          {
            ...result.content.groups[0]!,
            questions: [
              {
                questionId: 'choice-1',
                kind: QUESTION_KIND.SINGLE_CHOICE,
                prompt: documentFromText('Choose one'),
                options: [{ optionId: 'option-1', label: markedLabel }],
              },
            ],
          },
        ],
      },
      questions: [
        {
          questionId: 'choice-1',
          kind: QUESTION_KIND.SINGLE_CHOICE,
          selectedOptionId: 'option-1',
          correctOptionId: 'option-1',
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }
    const view = render(<LearningTestResult result={choiceResult} />)

    expect(view.container.querySelector('strong')).toHaveTextContent('Choice')
  })

  it('should_render_formatted_select_gap_labels_in_result_feedback', () => {
    const markedLabel = {
      schemaVersion: 1 as const,
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [
            {
              type: 'text' as const,
              text: 'Choice',
              marks: [{ type: INLINE_MARK.ITALIC }],
            },
          ],
        },
      ],
    }
    const gapResult: LearningResult = {
      ...result,
      content: {
        ...result.content,
        title: 'Gap result',
        groups: [
          {
            ...result.content.groups[0]!,
            questions: [
              {
                questionId: 'gap-question',
                kind: QUESTION_KIND.GAPS,
                prompt: {
                  schemaVersion: 1,
                  type: 'doc',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'gap', gapId: 'gap-1' }],
                    },
                  ],
                },
                configuration: {
                  gaps: [
                    {
                      gapId: 'gap-1',
                      mode: GAP_MODE.SELECT,
                      options: [{ optionId: 'option-1', label: markedLabel }],
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
      questions: [
        {
          questionId: 'gap-question',
          kind: QUESTION_KIND.GAPS,
          gaps: [
            {
              gapId: 'gap-1',
              mode: GAP_MODE.SELECT,
              selectedOptionId: 'option-1',
              correctOptionId: 'option-1',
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
    }
    const view = render(<LearningTestResult result={gapResult} />)

    expect(view.container.querySelector('em')).toHaveTextContent('Choice')
  })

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

  it('should_render_gaps_and_matching_results_together', () => {
    const mixedResult: LearningResult = {
      ...result,
      score: { earnedPoints: 2, maxPoints: 2, percentage: 100 },
      content: {
        ...result.content,
        groups: result.content.groups.map((group) => ({
          ...group,
          questions: [
            ...group.questions,
            {
              questionId: 'question-matching',
              kind: 'MATCHING',
              prompt: document,
              configuration: {
                left: [
                  { elementId: 'left-1', label: documentFromText('Left') },
                ],
                right: [
                  { elementId: 'right-1', label: documentFromText('Right') },
                ],
              },
            },
          ],
        })),
      },
      questions: [
        ...result.questions,
        {
          questionId: 'question-matching',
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
          ],
          earnedPoints: 1,
          maxPoints: 1,
          explanation: null,
        },
      ],
    }

    render(<LearningTestResult result={mixedResult} />)

    const questionHeadings = screen.getAllByRole('heading', { level: 4 })
    expect(questionHeadings[0]?.textContent).toContain('- I [Gap 1] can.')
    expect(questionHeadings[1]?.textContent).toContain('Match the pairs')
  })
})
