import { BadRequestException } from '@common/exceptions/domain.exception';
import { type SingleChoiceDraftContent } from './single-choice.types';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { validateChoiceQuestionPublication } from './validate-choice-question-publication';

export function validateSingleChoicePublication(question: SingleChoiceDraftContent): void {
  const optionIds = validateChoiceQuestionPublication(question);
  const correctOptionId = question.solution.correctOptionId;

  if (correctOptionId === null || !correctOptionId.trim()) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_ID_IS_REQUIRED);
  }

  if (!optionIds.has(correctOptionId)) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_ID_MUST_BE_ONE_OF_THE_OPTIONS);
  }
}
