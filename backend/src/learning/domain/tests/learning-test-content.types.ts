import type { LearningDocument } from '../documents/learning-document.types';
import type {
  PublishedSingleChoiceContent,
  SingleChoiceDraftContent,
} from '../questions/single-choice.types';
import type {
  PublishedTextQuestionContent,
  TextQuestionDraftContent,
} from '../questions/text-answer.types';

export type LearningTestDraftQuestion = SingleChoiceDraftContent | TextQuestionDraftContent;
export type PublishedLearningTestQuestion =
  PublishedSingleChoiceContent | PublishedTextQuestionContent;

export type LearningTestDraftContent = {
  readonly schemaVersion: 1;
  readonly title: string;
  readonly description: string;
  readonly groups: readonly LearningTestDraftGroup[];
};

export type LearningTestDraftGroup = {
  readonly groupId: string;
  readonly title: string;
  readonly instruction: LearningDocument;
  readonly material: LearningDocument;
  readonly questions: readonly LearningTestDraftQuestion[];
};

export type PublishedLearningTestContent = {
  readonly schemaVersion: 1;
  readonly title: string;
  readonly description: string;
  readonly groups: readonly PublishedLearningTestGroup[];
};

export type PublishedLearningTestGroup = {
  readonly groupId: string;
  readonly title: string;
  readonly instruction: LearningDocument;
  readonly material: LearningDocument;
  readonly questions: readonly PublishedLearningTestQuestion[];
};
