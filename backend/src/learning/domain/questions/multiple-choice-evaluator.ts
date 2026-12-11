import {
  BadRequestException,
  InternalErrorException,
} from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { QUESTION_TYPE } from '../enums/question-type';
import type {
  MultipleChoiceAnswer,
  MultipleChoiceResult,
  PublishedMultipleChoiceQuestion,
} from './multiple-choice.types';
import { CHOICE_LIMITS } from './choice-limits';

export class MultipleChoiceEvaluator {
  evaluate(
    question: PublishedMultipleChoiceQuestion,
    answer: MultipleChoiceAnswer | undefined,
  ): MultipleChoiceResult {
    assertPublishedQuestionIsConsistent(question);

    const selectedOptionIds = answer?.selectedOptionIds ?? [];
    if (answer !== undefined) {
      if (answer.questionId !== question.questionId) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
      const selectedIds = new Set(selectedOptionIds);
      if (
        selectedIds.size !== selectedOptionIds.length ||
        selectedOptionIds.some((optionId) => !question.optionIds.includes(optionId))
      ) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
    }

    const correctIds = new Set(question.correctOptionIds);
    const isCorrect =
      selectedOptionIds.length === correctIds.size &&
      selectedOptionIds.every((optionId) => correctIds.has(optionId));

    return {
      questionId: question.questionId,
      kind: QUESTION_TYPE.MULTIPLE_CHOICE,
      selectedOptionIds: [...selectedOptionIds],
      correctOptionIds: [...question.correctOptionIds],
      isCorrect,
      earnedPoints: isCorrect ? 1 : 0,
      maxPoints: 1,
    };
  }
}

function assertPublishedQuestionIsConsistent(question: PublishedMultipleChoiceQuestion): void {
  const optionIds = new Set(question.optionIds);
  const correctIds = new Set(question.correctOptionIds);
  if (
    question.kind !== QUESTION_TYPE.MULTIPLE_CHOICE ||
    !question.questionId ||
    optionIds.size !== question.optionIds.length ||
    question.optionIds.length < 2 ||
    question.optionIds.length > CHOICE_LIMITS.MAX_OPTIONS ||
    question.optionIds.some((id) => !id) ||
    correctIds.size !== question.correctOptionIds.length ||
    correctIds.size === 0 ||
    question.correctOptionIds.some((id) => !optionIds.has(id))
  ) {
    throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
  }
}
