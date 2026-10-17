import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { parseLearningTestAnswers } from '../../../application/validation/learning-test-answers.schema';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';

function answer(questionId: string) {
  return { questionId, kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId: 'option-a' };
}

describe('parseLearningTestAnswers', () => {
  it('should_accept_submission_when_all_questions_are_omitted', () => {
    expect(parseLearningTestAnswers([])).toEqual([]);
  });

  it('should_accept_submission_when_exactly_one_hundred_answers_are_provided', () => {
    const input = Array.from({ length: 100 }, (_, index) => answer(`q${index}`));

    expect(parseLearningTestAnswers(input)).toEqual(input);
  });

  it('should_reject_submission_when_one_hundred_and_one_answers_are_provided', () => {
    const input = Array.from({ length: 101 }, (_, index) => answer(`q${index}`));

    expect(() => parseLearningTestAnswers(input)).toThrow(BadRequestException);
    expect(() => parseLearningTestAnswers(input)).toThrow(LEARNING_ERRORS.TOO_MANY_ANSWERS(100));
  });

  it.each([
    { reason: 'null', input: null },
    { reason: 'undefined', input: undefined },
    { reason: 'object', input: {} },
    { reason: 'string', input: 'answers' },
  ])('should_reject_submission_when_input_is_$reason', ({ input }) => {
    expect(() => parseLearningTestAnswers(input)).toThrow(BadRequestException);
    expect(() => parseLearningTestAnswers(input)).toThrow(LEARNING_ERRORS.INVALID_ANSWERS_ARRAY);
  });

  it.each([
    { reason: 'null', invalid: null },
    { reason: 'wrong_kind', invalid: { ...answer('q2'), kind: QUESTION_TYPE.TEXT } },
    { reason: 'empty_question_id', invalid: answer('') },
    { reason: 'invalid_selection_type', invalid: { ...answer('q2'), selectedOptionId: 42 } },
    { reason: 'extra_score_field', invalid: { ...answer('q2'), earnedPoints: 100 } },
  ])('should_reject_the_entire_submission_when_one_element_has_$reason', ({ invalid }) => {
    const input = [answer('q1'), invalid, answer('q3')];

    expect(() => parseLearningTestAnswers(input)).toThrow(BadRequestException);
    expect(() => parseLearningTestAnswers(input)).toThrow(
      LEARNING_ERRORS.INVALID_SINGLE_CHOICE_ANSWER,
    );
  });

  it('should_normalize_missing_selection_and_preserve_order_when_answers_are_valid', () => {
    const input = [
      answer('q3'),
      { questionId: 'q1', kind: QUESTION_TYPE.SINGLE_CHOICE },
      { ...answer('q2'), selectedOptionId: null },
    ];

    expect(parseLearningTestAnswers(input)).toEqual([
      answer('q3'),
      { ...answer('q1'), selectedOptionId: null },
      { ...answer('q2'), selectedOptionId: null },
    ]);
    expect(input[1]).not.toHaveProperty('selectedOptionId');
  });

  it('should_preserve_duplicate_question_ids_for_the_evaluator_to_validate', () => {
    const input = [answer('q1'), answer('q1')];

    expect(parseLearningTestAnswers(input)).toEqual(input);
  });
});
