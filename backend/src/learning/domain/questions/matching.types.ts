import type { LearningDocument } from '../documents/learning-document.types';
import { QUESTION_TYPE } from '../enums/question-type';

export const MATCHING_LIMITS = { MAX_PAIRS: 20 } as const;

export type MatchingElement = {
  readonly elementId: string;
  readonly label: LearningDocument;
};

export type MatchingPair = {
  readonly leftId: string;
  readonly rightId: string;
};

export type MatchingContent = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.MATCHING;
  readonly prompt: LearningDocument;
  readonly configuration: {
    readonly left: readonly MatchingElement[];
    readonly right: readonly MatchingElement[];
  };
};

export type MatchingDraftContent = MatchingContent & {
  readonly solution: { readonly pairs: readonly MatchingPair[] };
  readonly explanation: LearningDocument;
};

export type PublishedMatchingContent = MatchingDraftContent;

export type MatchingScoringQuestion = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.MATCHING;
  readonly leftIds: readonly string[];
  readonly rightIds: readonly string[];
  readonly pairs: readonly MatchingPair[];
};

export type MatchingAnswer = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.MATCHING;
  readonly pairs: readonly MatchingPair[];
};

export type MatchingPairResult = {
  readonly leftId: string;
  readonly selectedRightId: string | null;
  readonly correctRightId: string;
  readonly isCorrect: boolean;
  readonly earnedPoints: 0 | 1;
  readonly maxPoints: 1;
};

export type MatchingResult = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.MATCHING;
  readonly pairs: readonly MatchingPairResult[];
  readonly earnedPoints: number;
  readonly maxPoints: number;
};
