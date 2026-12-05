import type {
  PublishedLearningTestContent,
  PublishedLearningTestQuestion,
} from '../tests/learning-test-content.types';
import { QUESTION_TYPE } from '../enums/question-type';

export function learningQuestionMaxPoints(question: PublishedLearningTestQuestion): number {
  switch (question.kind) {
    case QUESTION_TYPE.SINGLE_CHOICE:
    case QUESTION_TYPE.MULTIPLE_CHOICE:
    case QUESTION_TYPE.TEXT:
      return 1;
    case QUESTION_TYPE.GAPS:
      return question.configuration.gaps.length;
    case QUESTION_TYPE.MATCHING:
      return question.configuration.left.length;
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
