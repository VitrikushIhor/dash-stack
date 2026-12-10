import { BadRequestException, InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { GapsEvaluator } from '../../../domain/questions/gaps-evaluator';
import type { GapAnswer } from '../../../domain/questions/gaps.types';

describe('GapsEvaluator', () => {
  const evaluator = new GapsEvaluator();
  const question = {
    questionId: 'question-1',
    kind: QUESTION_TYPE.GAPS,
    configuration: {
      gaps: [
        { gapId: 'text-gap', mode: 'TEXT' },
        {
          gapId: 'select-gap',
          mode: 'SELECT',
          optionIds: ['when', 'until'],
        },
      ],
    },
    solution: {
      gaps: [
        { gapId: 'text-gap', mode: 'TEXT', acceptedAnswers: ['will', 'shall'] },
        { gapId: 'select-gap', mode: 'SELECT', correctOptionId: 'when' },
      ],
    },
  } as const;

  it('should_evaluate_each_gap_independently_and_keep_published_order', () => {
    expect(
      evaluator.evaluate(question, {
        questionId: question.questionId,
        kind: QUESTION_TYPE.GAPS,
        gaps: [
          { gapId: 'select-gap', mode: 'SELECT', selectedOptionId: 'until' },
          { gapId: 'text-gap', mode: 'TEXT', text: ' SHALL ' },
        ],
      }),
    ).toEqual({
      questionId: question.questionId,
      kind: QUESTION_TYPE.GAPS,
      gaps: [
        {
          gapId: 'text-gap',
          mode: 'TEXT',
          text: ' SHALL ',
          acceptedAnswers: ['will', 'shall'],
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
        {
          gapId: 'select-gap',
          mode: 'SELECT',
          selectedOptionId: 'until',
          correctOptionId: 'when',
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
      ],
      earnedPoints: 1,
      maxPoints: 2,
    });
  });

  it('should_mark_missing_or_blank_gap_answers_unanswered', () => {
    expect(
      evaluator.evaluate(question, {
        questionId: question.questionId,
        kind: QUESTION_TYPE.GAPS,
        gaps: [{ gapId: 'text-gap', mode: 'TEXT', text: '   ' }],
      }),
    ).toMatchObject({
      gaps: [
        { gapId: 'text-gap', text: null, isCorrect: false, earnedPoints: 0 },
        {
          gapId: 'select-gap',
          selectedOptionId: null,
          isCorrect: false,
          earnedPoints: 0,
        },
      ],
      earnedPoints: 0,
      maxPoints: 2,
    });
  });

  const invalidAnswerCases: readonly { reason: string; gaps: readonly GapAnswer[] }[] = [
    {
      reason: 'an_unknown_gap',
      gaps: [{ gapId: 'unknown', mode: 'TEXT', text: 'will' }],
    },
    {
      reason: 'a_mode_mismatch',
      gaps: [{ gapId: 'text-gap', mode: 'SELECT', selectedOptionId: 'when' }],
    },
    {
      reason: 'a_choice_from_another_gap',
      gaps: [{ gapId: 'select-gap', mode: 'SELECT', selectedOptionId: 'not-owned' }],
    },
    {
      reason: 'a_duplicate_gap_answer',
      gaps: [
        { gapId: 'text-gap', mode: 'TEXT', text: 'will' },
        { gapId: 'text-gap', mode: 'TEXT', text: 'shall' },
      ],
    },
  ];

  it.each(invalidAnswerCases)('should_reject_$reason', (_case) => {
    const { gaps } = _case;
    expect(() =>
      evaluator.evaluate(question, {
        questionId: question.questionId,
        kind: QUESTION_TYPE.GAPS,
        gaps,
      }),
    ).toThrow(new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER));
  });

  it('should_reject_an_inconsistent_published_question', () => {
    expect(() =>
      evaluator.evaluate(
        {
          ...question,
          solution: {
            gaps: [
              ...question.solution.gaps,
              { gapId: 'unknown', mode: 'TEXT', acceptedAnswers: ['x'] },
            ],
          },
        },
        undefined,
      ),
    ).toThrow(new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION));
  });
});
