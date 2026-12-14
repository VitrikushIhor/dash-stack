import { createHmac } from 'node:crypto';
import type { MatchingDraftContent } from '../../domain/questions/matching.types';
import type { MatchingPlayerContent } from '../dto/player/learning-test-player-content';
import {
  PRESENTATION_ALGORITHM,
  type PresentationAlgorithm,
  presentationAlgorithmOf,
} from './learning-presentation-seed';

export function toMatchingPlayer(
  question: MatchingDraftContent,
  presentationSeed: string,
): MatchingPlayerContent {
  return {
    questionId: question.questionId,
    kind: question.kind,
    prompt: question.prompt,
    configuration: {
      left: structuredClone(question.configuration.left),
      right: shuffleRight(question.configuration.right, presentationSeed, question.questionId),
    },
  };
}

type RightSideShuffle = <T extends { readonly elementId: string }>(
  elements: readonly T[],
  seed: string,
  questionId: string,
) => T[];

const RIGHT_SIDE_SHUFFLES: Readonly<Record<PresentationAlgorithm, RightSideShuffle>> = {
  [PRESENTATION_ALGORITHM.V1]: shuffleRightV1,
};

function shuffleRight<T extends { readonly elementId: string }>(
  elements: readonly T[],
  seed: string,
  questionId: string,
): T[] {
  return RIGHT_SIDE_SHUFFLES[presentationAlgorithmOf(seed)](elements, seed, questionId);
}

function shuffleRightV1<T extends { readonly elementId: string }>(
  elements: readonly T[],
  seed: string,
  questionId: string,
): T[] {
  return elements
    .map((element) => ({
      element,
      rank: createHmac('sha256', seed)
        .update(questionId)
        .update('\0')
        .update(element.elementId)
        .digest('hex'),
    }))
    .sort((left, right) =>
      left.rank === right.rank
        ? compareStrings(left.element.elementId, right.element.elementId)
        : compareStrings(left.rank, right.rank),
    )
    .map(({ element }) => structuredClone(element));
}

function compareStrings(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
