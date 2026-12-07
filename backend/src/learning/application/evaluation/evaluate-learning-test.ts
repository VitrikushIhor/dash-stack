import { BadRequestException } from './../../../common/exceptions/domain.exception';
import type {
  LearningQuestionAnswer,
  LearningQuestionResult,
} from '../../domain/questions/learning-question-answer.types';
import { calculateTestScore, type TestScore } from '../../domain/scoring/calculate-test-score';
import type {
  PublishedLearningTestContent,
  PublishedLearningTestQuestion,
} from '../../domain/tests/learning-test-content.types';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { SingleChoiceEvaluator } from '../../domain/questions/single-choice-evaluator';
import { toSingleChoiceScoring } from '../projections/to-single-choice-scoring';
import { TextAnswerEvaluator } from '../../domain/questions/text-answer-evaluator';
import { QUESTION_TYPE } from '../../domain/enums/question-type';

export function evaluateLearningTest(
  test: PublishedLearningTestContent,
  answers: readonly LearningQuestionAnswer[],
): LearningTestEvaluation {
  const questions = test.groups.flatMap((g) => g.questions);
  const questionIds = new Set(questions.map((question) => question.questionId));
  const answersByQuestionId = new Map<string, LearningQuestionAnswer>();

  for (const answer of answers) {
    if (answersByQuestionId.has(answer.questionId)) {
      throw new BadRequestException(LEARNING_ERRORS.DUPLICATE_QUESTION_ANSWER(answer.questionId));
    }
    if (!questionIds.has(answer.questionId)) {
      throw new BadRequestException(LEARNING_ERRORS.UNKNOWN_ANSWER_QUESTION(answer.questionId));
    }
    answersByQuestionId.set(answer.questionId, answer);
  }

  const singleChoiceEvaluator = new SingleChoiceEvaluator();
  const textAnswerEvaluator = new TextAnswerEvaluator();

  const questionResults: LearningQuestionResult[] = questions.map((question) => {
    const answer = answersByQuestionId.get(question.questionId);
    return evaluateQuestion(question, answer, singleChoiceEvaluator, textAnswerEvaluator);
  });

  return {
    questions: questionResults,
    score: calculateTestScore(questionResults),
  };
}

export type LearningTestEvaluation = {
  readonly questions: readonly LearningQuestionResult[];
  readonly score: TestScore;
};

function evaluateQuestion(
  question: PublishedLearningTestQuestion,
  answer: LearningQuestionAnswer | undefined,
  singleChoiceEvaluator: SingleChoiceEvaluator,
  textAnswerEvaluator: TextAnswerEvaluator,
): LearningQuestionResult {
  switch (question.kind) {
    case QUESTION_TYPE.SINGLE_CHOICE:
      if (answer?.kind === QUESTION_TYPE.TEXT) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
      return singleChoiceEvaluator.evaluate(toSingleChoiceScoring(question), answer);
    case QUESTION_TYPE.TEXT:
      return textAnswerEvaluator.evaluate(question, answer);
  }
}
