import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { validateSingleChoicePublication } from '../questions/validate-single-choice-publication';
import { validateTextQuestionPublication } from '../questions/validate-text-question-publication';
import type { LearningTestDraftContent } from './learning-test-content.types';
import { validateLearningTestContentLimits } from './validate-learning-test-content-limits';
import { QUESTION_TYPE } from '../enums/question-type';
import { validateMultipleChoicePublication } from '../questions/validate-multiple-choice-publication';
import { validateGapsPublication } from '../questions/validate-gaps-publication';
import { validateMatchingPublication } from '../questions/validate-matching-publication';

export function validateLearningTestPublication(draft: LearningTestDraftContent): void {
  validateLearningTestContentLimits(draft);
  if (!draft.title.trim()) {
    throw new BadRequestException(LEARNING_ERRORS.TEST_TITLE_CANNOT_BE_EMPTY);
  }

  if (!draft.groups.some((group) => group.questions.length > 0)) {
    throw new BadRequestException(LEARNING_ERRORS.TEST_QUESTIONS_REQUIRED);
  }

  for (const group of draft.groups) {
    for (const question of group.questions) {
      switch (question.kind) {
        case QUESTION_TYPE.SINGLE_CHOICE:
          validateSingleChoicePublication(question);
          break;
        case QUESTION_TYPE.MULTIPLE_CHOICE:
          validateMultipleChoicePublication(question);
          break;
        case QUESTION_TYPE.TEXT:
          validateTextQuestionPublication(question);
          break;
        case QUESTION_TYPE.GAPS:
          validateGapsPublication(question);
          break;
        case QUESTION_TYPE.MATCHING:
          validateMatchingPublication(question);
          break;
      }
    }
  }
}
