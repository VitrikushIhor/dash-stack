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
import { MultipleChoiceEvaluator } from '../../domain/questions/multiple-choice-evaluator';
import { toMultipleChoiceScoring } from '../projections/to-multiple-choice-scoring';
import { GapsEvaluator } from '../../domain/questions/gaps-evaluator';
import { toGapsScoring } from '../projections/to-gaps-scoring';
import { MatchingEvaluator } from '../../domain/questions/matching-evaluator';
import { toMatchingScoring } from '../projections/to-matching-scoring';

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
  const multipleChoiceEvaluator = new MultipleChoiceEvaluator();
  const gapsEvaluator = new GapsEvaluator();
  const matchingEvaluator = new MatchingEvaluator();

  const questionResults: LearningQuestionResult[] = questions.map((question) => {
    const answer = answersByQuestionId.get(question.questionId);
    return evaluateQuestion(
      question,
      answer,
      singleChoiceEvaluator,
      multipleChoiceEvaluator,
      textAnswerEvaluator,
      gapsEvaluator,
      matchingEvaluator,
    );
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
  multipleChoiceEvaluator: MultipleChoiceEvaluator,
  textAnswerEvaluator: TextAnswerEvaluator,
  gapsEvaluator: GapsEvaluator,
  matchingEvaluator: MatchingEvaluator,
): LearningQuestionResult {
  switch (question.kind) {
    case QUESTION_TYPE.SINGLE_CHOICE:
      if (answer !== undefined && answer.kind !== QUESTION_TYPE.SINGLE_CHOICE) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
      return singleChoiceEvaluator.evaluate(
        toSingleChoiceScoring(question),
        answer?.kind === QUESTION_TYPE.SINGLE_CHOICE ? answer : undefined,
      );
    case QUESTION_TYPE.MULTIPLE_CHOICE:
      if (answer !== undefined && answer.kind !== QUESTION_TYPE.MULTIPLE_CHOICE) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
      return multipleChoiceEvaluator.evaluate(
        toMultipleChoiceScoring(question),
        answer?.kind === QUESTION_TYPE.MULTIPLE_CHOICE ? answer : undefined,
      );
    case QUESTION_TYPE.TEXT:
      return textAnswerEvaluator.evaluate(question, answer);
    case QUESTION_TYPE.GAPS:
      if (answer !== undefined && answer.kind !== QUESTION_TYPE.GAPS) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
      return gapsEvaluator.evaluate(
        toGapsScoring(question),
        answer?.kind === QUESTION_TYPE.GAPS ? answer : undefined,
      );
    case QUESTION_TYPE.MATCHING:
      if (answer !== undefined && answer.kind !== QUESTION_TYPE.MATCHING) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
      return matchingEvaluator.evaluate(
        toMatchingScoring(question),
        answer?.kind === QUESTION_TYPE.MATCHING ? answer : undefined,
      );
  }
}
