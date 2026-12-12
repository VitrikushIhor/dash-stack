import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { countTextGraphemes } from '../documents/count-text-graphemes';
import { countDocumentGraphemes } from '../documents/count-document-graphemes';
import type { LearningDocument } from '../documents/learning-document.types';
import type {
  LearningTestDraftContent,
  LearningTestDraftQuestion,
} from './learning-test-content.types';
import { LEARNING_TEST_LIMITS } from './learning-test-limits';
import {
  validateChoiceLabelContentLimits,
  validateLearningQuestionContentLimits,
} from '../questions/validate-learning-question-content-limits';
import { QUESTION_TYPE } from '../enums/question-type';
import { GAP_MODE } from '../enums/gap-mode';

type LabelledElement = { readonly label: LearningDocument };

export function validateLearningTestContentLimits(draft: LearningTestDraftContent): void {
  if (countTextGraphemes(draft.title) > LEARNING_TEST_LIMITS.MAX_TITLE_GRAPHEMES) {
    throw new BadRequestException(LEARNING_ERRORS.TEST_TITLE_LIMIT_EXCEEDED);
  }
  if (countTextGraphemes(draft.description) > LEARNING_TEST_LIMITS.MAX_DESCRIPTION_GRAPHEMES) {
    throw new BadRequestException(LEARNING_ERRORS.TEST_DESCRIPTION_LIMIT_EXCEEDED);
  }
  for (const group of draft.groups) {
    if (
      countDocumentGraphemes(group.material) > LEARNING_TEST_LIMITS.MAX_GROUP_MATERIAL_GRAPHEMES
    ) {
      throw new BadRequestException(LEARNING_ERRORS.GROUP_MATERIAL_LIMIT_EXCEEDED);
    }
    for (const question of group.questions) {
      validateLearningQuestionContentLimits(question);
      validateChoiceLabelContentLimits(labelledElementsOf(question));
    }
  }
}

function labelledElementsOf(question: LearningTestDraftQuestion): readonly LabelledElement[] {
  switch (question.kind) {
    case QUESTION_TYPE.SINGLE_CHOICE:
      return question.options;
    case QUESTION_TYPE.MULTIPLE_CHOICE:
      return question.configuration.options;
    case QUESTION_TYPE.TEXT:
      return [];
    case QUESTION_TYPE.GAPS:
      return question.configuration.gaps.flatMap((gap) =>
        gap.mode === GAP_MODE.SELECT ? gap.options : [],
      );
    case QUESTION_TYPE.MATCHING:
      return [...question.configuration.left, ...question.configuration.right];
  }
}
