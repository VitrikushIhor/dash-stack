import { createHmac } from 'node:crypto';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { PublishedMatchingContent } from '../../domain/questions/matching.types';
import type { MatchingPlayerContent } from '../dto/learning-test-player-content';

export function toMatchingPlayer(
  question: PublishedMatchingContent,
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

function shuffleRight<T extends { readonly elementId: string }>(
  elements: readonly T[],
  seed: string,
  questionId: string,
): T[] {
  switch (getPresentationAlgorithmVersion(seed)) {
    case 'v1':
      return shuffleRightV1(elements, seed, questionId);
  }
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

function getPresentationAlgorithmVersion(seed: string): 'v1' {
  const separatorIndex = seed.indexOf(':');
  if (separatorIndex === -1) return 'v1';
  const prefix = seed.slice(0, separatorIndex);
  if (prefix === 'v1') return 'v1';
  throw new InternalErrorException(LEARNING_ERRORS.UNSUPPORTED_PRESENTATION_VERSION);
}

function compareStrings(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
