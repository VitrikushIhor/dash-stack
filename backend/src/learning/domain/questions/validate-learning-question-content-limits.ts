import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { countDocumentGraphemes } from '../documents/count-document-graphemes';
import { LEARNING_QUESTION_LIMITS } from './learning-question-limits';
import { CHOICE_LIMITS } from './choice-limits';
import type { GapLearningDocument, LearningDocument } from '../documents/learning-document.types';

export function validateLearningQuestionContentLimits(question: {
  readonly prompt: LearningDocument | GapLearningDocument;
  readonly explanation: LearningDocument;
}): void {
  if (countDocumentGraphemes(question.prompt) > LEARNING_QUESTION_LIMITS.MAX_PROMPT_GRAPHEMES) {
    throw new BadRequestException(LEARNING_ERRORS.PROMPT_TEXT_LIMIT_EXCEEDED);
  }
  if (
    countDocumentGraphemes(question.explanation) >
    LEARNING_QUESTION_LIMITS.MAX_EXPLANATION_GRAPHEMES
  ) {
    throw new BadRequestException(LEARNING_ERRORS.EXPLANATION_TEXT_LIMIT_EXCEEDED);
  }
}

export function validateChoiceLabelContentLimits(
  options: readonly { readonly label: LearningDocument }[],
): void {
  if (
    options.some(
      (option) => countDocumentGraphemes(option.label) > CHOICE_LIMITS.MAX_LABEL_GRAPHEMES,
    )
  ) {
    throw new BadRequestException(LEARNING_ERRORS.OPTION_LABEL_TEXT_LIMIT_EXCEEDED);
  }
}
