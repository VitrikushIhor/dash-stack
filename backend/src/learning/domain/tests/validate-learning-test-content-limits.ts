import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { countTextGraphemes } from '../documents/count-text-graphemes';
import { countDocumentGraphemes } from '../documents/count-document-graphemes';
import type { LearningTestDraftContent } from './learning-test-content.types';
import { LEARNING_TEST_LIMITS } from './learning-test-limits';
import {
  validateChoiceLabelContentLimits,
  validateLearningQuestionContentLimits,
} from '../questions/validate-learning-question-content-limits';
import { QUESTION_TYPE } from '../enums/question-type';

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
      if (question.kind === QUESTION_TYPE.SINGLE_CHOICE) {
        validateChoiceLabelContentLimits(question.options);
      } else if (question.kind === QUESTION_TYPE.MULTIPLE_CHOICE) {
        validateChoiceLabelContentLimits(question.configuration.options);
      } else if (question.kind === QUESTION_TYPE.GAPS) {
        for (const gap of question.configuration.gaps) {
          if (gap.mode === 'SELECT') validateChoiceLabelContentLimits(gap.options);
        }
      } else if (question.kind === QUESTION_TYPE.MATCHING) {
        validateChoiceLabelContentLimits([
          ...question.configuration.left,
          ...question.configuration.right,
        ]);
      }
    }
  }
}
