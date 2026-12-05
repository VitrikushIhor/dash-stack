import { BadRequestException, InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { MultipleChoiceEvaluator } from '../../../domain/questions/multiple-choice-evaluator';

describe('MultipleChoiceEvaluator', () => {
  const evaluator = new MultipleChoiceEvaluator();
  const question = {
    questionId: 'question-1',
    kind: QUESTION_TYPE.MULTIPLE_CHOICE,
    optionIds: ['a', 'b', 'c'],
    correctOptionIds: ['a', 'c'],
  } as const;

  it('should_mark_the_answer_correct_when_selected_set_matches_regardless_of_order', () => {
    expect(
      evaluator.evaluate(question, {
        questionId: question.questionId,
        kind: QUESTION_TYPE.MULTIPLE_CHOICE,
        selectedOptionIds: ['c', 'a'],
      }),
    ).toEqual({
      questionId: question.questionId,
      kind: QUESTION_TYPE.MULTIPLE_CHOICE,
      selectedOptionIds: ['c', 'a'],
      correctOptionIds: ['a', 'c'],
      isCorrect: true,
      earnedPoints: 1,
      maxPoints: 1,
    });
  });

  it.each([
    { selectedOptionIds: ['a'], reason: 'missing_correct_option' },
    { selectedOptionIds: ['a', 'b', 'c'], reason: 'selected_extra_option' },
    { selectedOptionIds: [], reason: 'unanswered' },
  ])('should_award_zero_when_$reason', ({ selectedOptionIds }) => {
    expect(
      evaluator.evaluate(question, {
        questionId: question.questionId,
        kind: QUESTION_TYPE.MULTIPLE_CHOICE,
        selectedOptionIds,
      }),
    ).toMatchObject({ isCorrect: false, earnedPoints: 0, maxPoints: 1 });
  });

  it('should_award_zero_when_no_answer_is_submitted', () => {
    expect(evaluator.evaluate(question, undefined)).toMatchObject({
      selectedOptionIds: [],
      correctOptionIds: ['a', 'c'],
      isCorrect: false,
      earnedPoints: 0,
    });
  });

  it.each([
    ['duplicate_selection', ['a', 'a']],
    ['unknown_option', ['a', 'missing']],
  ])('should_reject_%s_answer', (_reason, selectedOptionIds) => {
    expect(() =>
      evaluator.evaluate(question, {
        questionId: question.questionId,
        kind: QUESTION_TYPE.MULTIPLE_CHOICE,
        selectedOptionIds,
      }),
    ).toThrow(new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER));
  });

  it('should_reject_inconsistent_published_question', () => {
    expect(() =>
      evaluator.evaluate({ ...question, correctOptionIds: ['a', 'missing'] }, undefined),
    ).toThrow(new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION));
  });
});
