import { BadRequestException } from './../../../common/exceptions/domain.exception';
import type {
  SingleChoiceAnswer,
  SingleChoiceResult,
} from '../../domain/questions/single-choice.types';
import { calculateTestScore, type TestScore } from '../../domain/scoring/calculate-test-score';
import type { PublishedLearningTestContent } from '../../domain/tests/learning-test-content.types';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { SingleChoiceEvaluator } from '../../domain/questions/single-choice-evaluator';
import { toSingleChoiceScoring } from '../projections/to-single-choice-scoring';

export function evaluateLearningTest(
  test: PublishedLearningTestContent,
  answers: readonly SingleChoiceAnswer[],
): LearningTestEvaluation {
  const questions = test.groups.flatMap((g) => g.questions);
  const questionIds = new Set(questions.map((question) => question.questionId));
  const answersByQuestionId = new Map<string, SingleChoiceAnswer>();

  for (const answer of answers) {
    if (answersByQuestionId.has(answer.questionId)) {
      throw new BadRequestException(LEARNING_ERRORS.DUPLICATE_QUESTION_ANSWER(answer.questionId));
    }
    if (!questionIds.has(answer.questionId)) {
      throw new BadRequestException(LEARNING_ERRORS.UNKNOWN_ANSWER_QUESTION(answer.questionId));
    }
    answersByQuestionId.set(answer.questionId, answer);
  }

  const evaluator = new SingleChoiceEvaluator();

  const questionResults: SingleChoiceResult[] = questions.map((question) => {
    const answer = answersByQuestionId.get(question.questionId);
    const transformedQuestion = toSingleChoiceScoring(question);
    return evaluator.evaluate(transformedQuestion, answer);
  });

  return {
    questions: questionResults,
    score: calculateTestScore(questionResults),
  };
}

export type LearningTestEvaluation = {
  readonly questions: readonly SingleChoiceResult[];
  readonly score: TestScore;
};
