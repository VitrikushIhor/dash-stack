import type { GapLearningDocument, LearningDocument } from '../documents/learning-document.types';
import { QUESTION_TYPE } from '../enums/question-type';
import type { GAP_MODE } from '../enums/gap-mode';

export const GAPS_LIMITS = {
  MAX_GAPS: 20,
} as const;

export type GapOption = {
  readonly optionId: string;
  readonly label: LearningDocument;
};

export type TextGapDefinition = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.TEXT;
};

export type SelectGapDefinition = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.SELECT;
  readonly options: readonly GapOption[];
};

export type GapDefinition = TextGapDefinition | SelectGapDefinition;

export type TextGapSolution = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.TEXT;
  readonly acceptedAnswers: readonly string[];
};

export type SelectGapSolution = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.SELECT;
  readonly correctOptionId: string | null;
};

export type GapSolution = TextGapSolution | SelectGapSolution;

export type GapsQuestionContent = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.GAPS;
  readonly prompt: GapLearningDocument;
};

export type GapsDraftContent = GapsQuestionContent & {
  readonly configuration: { readonly gaps: readonly GapDefinition[] };
  readonly solution: { readonly gaps: readonly GapSolution[] };
  readonly explanation: LearningDocument;
};

export type PublishedSelectGapSolution = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.SELECT;
  readonly correctOptionId: string;
};

export type PublishedGapSolution = TextGapSolution | PublishedSelectGapSolution;

export type PublishedGapsContent = Omit<GapsDraftContent, 'solution'> & {
  readonly solution: { readonly gaps: readonly PublishedGapSolution[] };
};

export type GapsScoringDefinition =
  | { readonly gapId: string; readonly mode: typeof GAP_MODE.TEXT }
  | {
      readonly gapId: string;
      readonly mode: typeof GAP_MODE.SELECT;
      readonly optionIds: readonly string[];
    };

export type GapsScoringQuestion = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.GAPS;
  readonly configuration: { readonly gaps: readonly GapsScoringDefinition[] };
  readonly solution: { readonly gaps: readonly PublishedGapSolution[] };
};

export type TextGapAnswer = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.TEXT;
  readonly text: string;
};

export type SelectGapAnswer = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.SELECT;
  readonly selectedOptionId: string | null;
};

export type GapAnswer = TextGapAnswer | SelectGapAnswer;

export type GapsAnswer = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.GAPS;
  readonly gaps: readonly GapAnswer[];
};

export type TextGapResult = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.TEXT;
  readonly text: string | null;
  readonly acceptedAnswers: readonly string[];
  readonly isCorrect: boolean;
  readonly earnedPoints: 0 | 1;
  readonly maxPoints: 1;
};

export type SelectGapResult = {
  readonly gapId: string;
  readonly mode: typeof GAP_MODE.SELECT;
  readonly selectedOptionId: string | null;
  readonly correctOptionId: string;
  readonly isCorrect: boolean;
  readonly earnedPoints: 0 | 1;
  readonly maxPoints: 1;
};

export type GapResult = TextGapResult | SelectGapResult;

export type GapsResult = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.GAPS;
  readonly gaps: readonly GapResult[];
  readonly earnedPoints: number;
  readonly maxPoints: number;
};
