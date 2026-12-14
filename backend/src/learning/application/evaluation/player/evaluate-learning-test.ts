import { BadRequestException } from '@common/exceptions/domain.exception';
import type {
  LearningQuestionAnswer,
  LearningQuestionResult,
} from '../../../domain/questions/learning-question-answer.types';
import { calculateTestScore, type TestScore } from '../../../domain/scoring/calculate-test-score';
import type {
  PublishedLearningTestContent,
  PublishedLearningTestQuestion,
} from '../../../domain/tests/learning-test-content.types';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { SingleChoiceEvaluator } from '../../../domain/questions/single-choice-evaluator';
import { MultipleChoiceEvaluator } from '../../../domain/questions/multiple-choice-evaluator';
import { TextAnswerEvaluator } from '../../../domain/questions/text-answer-evaluator';
import { GapsEvaluator } from '../../../domain/questions/gaps-evaluator';
import { MatchingEvaluator } from '../../../domain/questions/matching-evaluator';
import { toSingleChoiceScoring } from '../../projections/to-single-choice-scoring';
import { toMultipleChoiceScoring } from '../../projections/to-multiple-choice-scoring';
import { toGapsScoring } from '../../projections/to-gaps-scoring';
import { toMatchingScoring } from '../../projections/to-matching-scoring';

export type LearningTestEvaluation = {
  readonly questions: readonly LearningQuestionResult[];
  readonly score: TestScore;
};

type AnswerKind = LearningQuestionAnswer['kind'];
type AnswerOfKind<K extends AnswerKind> = Extract<LearningQuestionAnswer, { kind: K }>;

const singleChoiceEvaluator = new SingleChoiceEvaluator();
const multipleChoiceEvaluator = new MultipleChoiceEvaluator();
const textAnswerEvaluator = new TextAnswerEvaluator();
const gapsEvaluator = new GapsEvaluator();
const matchingEvaluator = new MatchingEvaluator();

export function evaluateLearningTest(
  test: PublishedLearningTestContent,
  answers: readonly LearningQuestionAnswer[],
): LearningTestEvaluation {
  const questions = test.groups.flatMap((group) => group.questions);
  const answersByQuestionId = indexAnswersByQuestion(questions, answers);
  const questionResults = questions.map((question) =>
    evaluateQuestion(question, answersByQuestionId.get(question.questionId)),
  );

  return {
    questions: questionResults,
    score: calculateTestScore(questionResults),
  };
}

function indexAnswersByQuestion(
  questions: readonly PublishedLearningTestQuestion[],
  answers: readonly LearningQuestionAnswer[],
): ReadonlyMap<string, LearningQuestionAnswer> {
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
  return answersByQuestionId;
}

function evaluateQuestion(
  question: PublishedLearningTestQuestion,
  answer: LearningQuestionAnswer | undefined,
): LearningQuestionResult {
  switch (question.kind) {
    case QUESTION_TYPE.SINGLE_CHOICE:
      return singleChoiceEvaluator.evaluate(
        toSingleChoiceScoring(question),
        answerOfKind(answer, QUESTION_TYPE.SINGLE_CHOICE),
      );
    case QUESTION_TYPE.MULTIPLE_CHOICE:
      return multipleChoiceEvaluator.evaluate(
        toMultipleChoiceScoring(question),
        answerOfKind(answer, QUESTION_TYPE.MULTIPLE_CHOICE),
      );
    case QUESTION_TYPE.TEXT:
      return textAnswerEvaluator.evaluate(question, answerOfKind(answer, QUESTION_TYPE.TEXT));
    case QUESTION_TYPE.GAPS:
      return gapsEvaluator.evaluate(
        toGapsScoring(question),
        answerOfKind(answer, QUESTION_TYPE.GAPS),
      );
    case QUESTION_TYPE.MATCHING:
      return matchingEvaluator.evaluate(
        toMatchingScoring(question),
        answerOfKind(answer, QUESTION_TYPE.MATCHING),
      );
  }
}

// A skipped question has no answer; an answer of another kind is a malformed submission.
function answerOfKind<K extends AnswerKind>(
  answer: LearningQuestionAnswer | undefined,
  kind: K,
): AnswerOfKind<K> | undefined {
  if (answer === undefined) return undefined;
  if (!isAnswerOfKind(answer, kind)) throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
  return answer;
}

function isAnswerOfKind<K extends AnswerKind>(
  answer: LearningQuestionAnswer,
  kind: K,
): answer is AnswerOfKind<K> {
  return answer.kind === kind;
}
