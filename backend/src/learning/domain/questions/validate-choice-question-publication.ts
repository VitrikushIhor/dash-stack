import { BadRequestException } from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { extractDocumentText } from '../documents/extract-document-text';
import { normalizeChoiceLabel } from './normalize-choice-label';
import { CHOICE_LIMITS } from './choice-limits';
import type { LearningDocument } from '../documents/learning-document.types';
import {
  validateChoiceLabelContentLimits,
  validateLearningQuestionContentLimits,
} from './validate-learning-question-content-limits';

type ChoiceQuestionForPublication = {
  readonly prompt: LearningDocument;
  readonly explanation: LearningDocument;
  readonly options: readonly {
    readonly optionId: string;
    readonly label: LearningDocument;
  }[];
};

export function validateChoiceQuestionPublication(
  question: ChoiceQuestionForPublication,
): ReadonlySet<string> {
  validateLearningQuestionContentLimits(question);
  validateChoiceLabelContentLimits(question.options);
  if (!extractDocumentText(question.prompt).trim()) {
    throw new BadRequestException(LEARNING_ERRORS.PROMPT_CANNOT_BE_EMPTY);
  }
  if (question.options.length < 2 || question.options.length > CHOICE_LIMITS.MAX_OPTIONS) {
    throw new BadRequestException(LEARNING_ERRORS.OPTIONS_MUST_BE_BETWEEN_2_AND_10);
  }

  const optionIds = new Set<string>();
  const optionLabels = new Set<string>();
  for (const option of question.options) {
    const normalizedLabel = normalizeChoiceLabel(option.label);
    if (!normalizedLabel) {
      throw new BadRequestException(LEARNING_ERRORS.OPTION_LABEL_CANNOT_BE_EMPTY);
    }
    if (optionLabels.has(normalizedLabel)) {
      throw new BadRequestException(LEARNING_ERRORS.OPTION_LABELS_MUST_BE_UNIQUE);
    }
    if (!option.optionId.trim()) {
      throw new BadRequestException(LEARNING_ERRORS.OPTION_ID_CANNOT_BE_EMPTY);
    }
    if (optionIds.has(option.optionId)) {
      throw new BadRequestException(LEARNING_ERRORS.OPTION_IDS_MUST_BE_UNIQUE);
    }
    optionLabels.add(normalizedLabel);
    optionIds.add(option.optionId);
  }
  return optionIds;
}
