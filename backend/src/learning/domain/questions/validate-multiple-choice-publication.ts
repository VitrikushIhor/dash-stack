import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import type { MultipleChoiceDraftContent } from './multiple-choice.types';
import { validateChoiceQuestionPublication } from './validate-choice-question-publication';

export function validateMultipleChoicePublication(question: MultipleChoiceDraftContent): void {
  const options = question.configuration.options;
  const optionIds = validateChoiceQuestionPublication({ ...question, options });

  const correctOptionIds = question.solution.correctOptionIds;
  if (correctOptionIds.length === 0) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_IDS_ARE_REQUIRED);
  }
  const correctIds = new Set(correctOptionIds);
  if (correctIds.size !== correctOptionIds.length) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_IDS_MUST_BE_UNIQUE);
  }
  if (correctOptionIds.some((id) => !optionIds.has(id))) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_IDS_MUST_REFERENCE_OPTIONS);
  }
}
