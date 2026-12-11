import type { LearningDocument } from '../documents/learning-document.types';
import { QUESTION_TYPE } from '../enums/question-type';

export type PublishedMultipleChoiceQuestion = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.MULTIPLE_CHOICE;
  readonly optionIds: readonly string[];
  readonly correctOptionIds: readonly string[];
};

export type MultipleChoiceAnswer = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.MULTIPLE_CHOICE;
  readonly selectedOptionIds: readonly string[];
};

export type MultipleChoiceResult = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.MULTIPLE_CHOICE;
  readonly selectedOptionIds: readonly string[];
  readonly correctOptionIds: readonly string[];
  readonly isCorrect: boolean;
  readonly earnedPoints: 0 | 1;
  readonly maxPoints: 1;
};

export type MultipleChoiceOption = {
  readonly optionId: string;
  readonly label: LearningDocument;
};

export type MultipleChoiceContent = {
  readonly questionId: string;
  readonly kind: typeof QUESTION_TYPE.MULTIPLE_CHOICE;
  readonly prompt: LearningDocument;
  readonly configuration: { readonly options: readonly MultipleChoiceOption[] };
};

export interface PublishedMultipleChoiceContent extends MultipleChoiceContent {
  readonly solution: { readonly correctOptionIds: readonly string[] };
  readonly explanation: LearningDocument;
}

export interface MultipleChoiceDraftContent extends MultipleChoiceContent {
  readonly solution: { readonly correctOptionIds: readonly string[] };
  readonly explanation: LearningDocument;
}
