import {
  BadRequestException,
  InternalErrorException,
} from '../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../constant/learning-errors';
import { QUESTION_TYPE } from '../enums/question-type';
import {
  MATCHING_LIMITS,
  type MatchingAnswer,
  type MatchingPair,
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
  const isConsistent =
    question.kind === QUESTION_TYPE.MATCHING &&
    question.questionId.trim().length > 0 &&
    hasValidSides(question.leftIds, question.rightIds) &&
    isCompleteBijection(question.pairs, question.leftIds, question.rightIds);
  if (!isConsistent) {
    throw new InternalErrorException(LEARNING_ERRORS.INCONSISTENT_QUESTION);
  }
}

function hasValidSides(leftIds: readonly string[], rightIds: readonly string[]): boolean {
  const pairCount = leftIds.length;
  return (
    pairCount >= MATCHING_LIMITS.MIN_PAIRS &&
    pairCount <= MATCHING_LIMITS.MAX_PAIRS &&
    rightIds.length === pairCount &&
    hasUniqueNonEmptyIds([...leftIds, ...rightIds])
  );
}

// Every left and every right element appears in exactly one pair.
function isCompleteBijection(
  pairs: readonly MatchingPair[],
  leftIds: readonly string[],
  rightIds: readonly string[],
): boolean {
  return (
    pairs.length === leftIds.length &&
    isSameIdSet(
      pairs.map(({ leftId }) => leftId),
      leftIds,
    ) &&
    isSameIdSet(
      pairs.map(({ rightId }) => rightId),
      rightIds,
    )
  );
}

function hasUniqueNonEmptyIds(ids: readonly string[]): boolean {
  return new Set(ids).size === ids.length && ids.every((id) => id.trim().length > 0);
}

function isSameIdSet(candidate: readonly string[], expected: readonly string[]): boolean {
  const expectedIds = new Set(expected);
  return (
    new Set(candidate).size === expectedIds.size && candidate.every((id) => expectedIds.has(id))
  );
}
