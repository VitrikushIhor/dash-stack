import {
  BadRequestException,
  InternalErrorException,
} from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { QUESTION_TYPE } from '../enums/question-type';
import {
  MATCHING_LIMITS,
  type MatchingAnswer,
  type MatchingPairResult,
  type MatchingResult,
  type MatchingScoringQuestion,
} from './matching.types';

export class MatchingEvaluator {
  evaluate(question: MatchingScoringQuestion, answer: MatchingAnswer | undefined): MatchingResult {
    assertPublishedMatchingQuestionIsConsistent(question);
    if (
      answer !== undefined &&
      (answer.questionId !== question.questionId || answer.kind !== QUESTION_TYPE.MATCHING)
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
    }

    const leftIds = new Set(question.leftIds);
    const rightIds = new Set(question.rightIds);
    const submittedByLeft = new Map<string, string>();
    const submittedRightIds = new Set<string>();
    for (const pair of answer?.pairs ?? []) {
      if (
        !leftIds.has(pair.leftId) ||
        !rightIds.has(pair.rightId) ||
        submittedByLeft.has(pair.leftId) ||
        submittedRightIds.has(pair.rightId)
      ) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWER);
      }
      submittedByLeft.set(pair.leftId, pair.rightId);
      submittedRightIds.add(pair.rightId);
    }

    const correctByLeft = new Map(question.pairs.map(({ leftId, rightId }) => [leftId, rightId]));
    const pairs = question.leftIds.map((leftId): MatchingPairResult => {
      const selectedRightId = submittedByLeft.get(leftId) ?? null;
      const correctRightId = correctByLeft.get(leftId);
      if (correctRightId === undefined) {
        throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
      }
      const isCorrect = selectedRightId === correctRightId;
      return {
        leftId,
        selectedRightId,
        correctRightId,
        isCorrect,
        earnedPoints: isCorrect ? 1 : 0,
        maxPoints: 1,
      };
    });

    return {
      questionId: question.questionId,
      kind: QUESTION_TYPE.MATCHING,
      pairs,
      earnedPoints: pairs.reduce((total, pair) => total + pair.earnedPoints, 0),
      maxPoints: pairs.length,
    };
  }
}

function assertPublishedMatchingQuestionIsConsistent(question: MatchingScoringQuestion): void {
  const leftIds = new Set(question.leftIds);
  const rightIds = new Set(question.rightIds);
  const pairLeftIds = new Set(question.pairs.map(({ leftId }) => leftId));
  const pairRightIds = new Set(question.pairs.map(({ rightId }) => rightId));
  if (
    question.kind !== QUESTION_TYPE.MATCHING ||
    !question.questionId.trim() ||
    leftIds.size < 2 ||
    leftIds.size > MATCHING_LIMITS.MAX_PAIRS ||
    rightIds.size !== leftIds.size ||
    [...leftIds].some((id) => rightIds.has(id)) ||
    rightIds.size !== question.rightIds.length ||
    leftIds.size !== question.leftIds.length ||
    [...leftIds, ...rightIds].some((id) => !id.trim()) ||
    question.pairs.length !== leftIds.size ||
    pairLeftIds.size !== leftIds.size ||
    pairRightIds.size !== rightIds.size ||
    [...pairLeftIds].some((id) => !leftIds.has(id)) ||
    [...pairRightIds].some((id) => !rightIds.has(id))
  ) {
    throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
  }
}
