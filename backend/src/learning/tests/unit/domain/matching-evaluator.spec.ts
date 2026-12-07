import {
  BadRequestException,
  InternalErrorException,
} from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { MatchingEvaluator } from '../../../domain/questions/matching-evaluator';

describe('MatchingEvaluator', () => {
  const evaluator = new MatchingEvaluator();
  const question = {
    questionId: 'q1',
    kind: QUESTION_TYPE.MATCHING,
    leftIds: ['l1', 'l2', 'l3'],
    rightIds: ['r1', 'r2', 'r3'],
    pairs: [
      { leftId: 'l1', rightId: 'r2' },
      { leftId: 'l2', rightId: 'r3' },
      { leftId: 'l3', rightId: 'r1' },
    ],
  } as const;

  it('should_score_each_left_element_and_zero_for_omitted_mappings', () => {
    expect(
      evaluator.evaluate(question, {
        questionId: 'q1',
        kind: QUESTION_TYPE.MATCHING,
        pairs: [
          { leftId: 'l1', rightId: 'r2' },
          { leftId: 'l2', rightId: 'r1' },
        ],
      }),
    ).toEqual({
      questionId: 'q1',
      kind: QUESTION_TYPE.MATCHING,
      pairs: [
        {
          leftId: 'l1',
          selectedRightId: 'r2',
          correctRightId: 'r2',
          isCorrect: true,
          earnedPoints: 1,
          maxPoints: 1,
        },
        {
          leftId: 'l2',
          selectedRightId: 'r1',
          correctRightId: 'r3',
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
        {
          leftId: 'l3',
          selectedRightId: null,
          correctRightId: 'r1',
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
      ],
      earnedPoints: 1,
      maxPoints: 3,
    });
  });

  it('should_reject_unknown_ids_duplicate_lefts_and_reused_rights', () => {
    const invalidAnswers = [
      [{ leftId: 'foreign', rightId: 'r1' }],
      [
        { leftId: 'l1', rightId: 'r1' },
        { leftId: 'l1', rightId: 'r2' },
      ],
      [
        { leftId: 'l1', rightId: 'r1' },
        { leftId: 'l2', rightId: 'r1' },
      ],
      [{ leftId: 'l1', rightId: 'foreign' }],
    ];

    for (const pairs of invalidAnswers) {
      expect(() =>
        evaluator.evaluate(question, {
          questionId: 'q1',
          kind: QUESTION_TYPE.MATCHING,
          pairs,
        }),
      ).toThrow(new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER));
    }
  });

  it('should_reject_a_published_question_that_is_not_a_bijection', () => {
    expect(() =>
      evaluator.evaluate({ ...question, pairs: question.pairs.slice(1) }, undefined),
    ).toThrow(new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION));
  });

  it('should_reject_published_questions_with_ids_shared_between_sides', () => {
    const overlappingIds = {
      ...question,
      leftIds: ['l1', 'l2'],
      rightIds: ['l1', 'r2'],
      pairs: [
        { leftId: 'l1', rightId: 'l1' },
        { leftId: 'l2', rightId: 'r2' },
      ],
    } as const;

    expect(() => evaluator.evaluate(overlappingIds, undefined)).toThrow(
      new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION),
    );
  });

  it('should_award_zero_points_when_the_matching_question_is_unanswered', () => {
    expect(evaluator.evaluate(question, undefined)).toEqual({
      questionId: 'q1',
      kind: QUESTION_TYPE.MATCHING,
      pairs: [
        {
          leftId: 'l1',
          selectedRightId: null,
          correctRightId: 'r2',
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
        {
          leftId: 'l2',
          selectedRightId: null,
          correctRightId: 'r3',
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
        {
          leftId: 'l3',
          selectedRightId: null,
          correctRightId: 'r1',
          isCorrect: false,
          earnedPoints: 0,
          maxPoints: 1,
        },
      ],
      earnedPoints: 0,
      maxPoints: 3,
    });
  });
});
