import type { Prisma } from '@prisma/client';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import type {
  LearningTestDraftQuestion,
  PublishedLearningTestQuestion,
} from '../../../domain/tests/learning-test-content.types';

export function toPersistedQuestionConfiguration(
  question: LearningTestDraftQuestion | PublishedLearningTestQuestion,
): Prisma.InputJsonValue {
  if (question.kind !== QUESTION_TYPE.SINGLE_CHOICE) return question.configuration;
  return {
    options: question.options.map((option) => ({
      optionId: option.optionId,
      label: option.label,
    })),
  };
}
