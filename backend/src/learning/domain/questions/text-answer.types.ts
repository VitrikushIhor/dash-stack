import type { LearningDocument } from '../documents/learning-document.types';
import { QUESTION_TYPE } from '../enums/question-type';

export type TextAnswer = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.TEXT;
  readonly text: string;
};

export type TextAnswerResult = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.TEXT;
  readonly text: string | null;
  readonly acceptedAnswers: readonly string[];
  readonly isCorrect: boolean;
  readonly earnedPoints: 0 | 1;
  readonly maxPoints: 1;
};

export type TextQuestionContent = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.TEXT;
  readonly prompt: LearningDocument;
};

export type PublishedTextQuestionContent = TextQuestionContent & {
  readonly configuration: Record<string, never>;
  readonly solution: { readonly acceptedAnswers: readonly string[] };
  readonly explanation: LearningDocument;
};

export type TextQuestionDraftContent = TextQuestionContent & {
  readonly configuration: Record<string, never>;
  readonly solution: { readonly acceptedAnswers: readonly string[] };
  readonly explanation: LearningDocument;
};

export const TEXT_ANSWER_LIMITS = {
  MAX_ACCEPTED_ANSWERS: 20,
  MAX_ANSWER_GRAPHEMES: 500,
} as const;
