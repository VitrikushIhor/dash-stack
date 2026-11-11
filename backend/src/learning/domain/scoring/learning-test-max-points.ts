import type { PublishedLearningTestContent } from '../tests/learning-test-content.types';
import type { PublishedSingleChoiceContent } from '../questions/single-choice.types';
import { QUESTION_TYPE } from '../enums/question-type';

export function learningQuestionMaxPoints(question: PublishedSingleChoiceContent): number {
  switch (question.kind) {
    case QUESTION_TYPE.SINGLE_CHOICE:
      return 1;
  }
}

export function learningTestMaxPoints(content: PublishedLearningTestContent): number {
  return content.groups.reduce(
    (total, group) =>
      total +
      group.questions.reduce((sum, question) => sum + learningQuestionMaxPoints(question), 0),
    0,
  );
}
