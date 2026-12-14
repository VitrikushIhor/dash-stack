import { LearningDocument } from '../../../domain/documents/learning-document.types';
import { SingleChoiceContent } from '../../../domain/questions/single-choice.types';
import { TextQuestionContent } from '../../../domain/questions/text-answer.types';
import type {
  MultipleChoiceContent,
  MultipleChoiceOption,
} from '../../../domain/questions/multiple-choice.types';
import type { GapsQuestionContent, GapDefinition } from '../../../domain/questions/gaps.types';
import type { MatchingContent } from '../../../domain/questions/matching.types';

export type MultipleChoicePlayerContent = {
  readonly questionId: string;
  readonly kind: MultipleChoiceContent['kind'];
  readonly prompt: LearningDocument;
  readonly options: readonly MultipleChoiceOption[];
};

export type GapsPlayerContent = GapsQuestionContent & {
  readonly configuration: { readonly gaps: readonly GapDefinition[] };
};

export type MatchingPlayerContent = MatchingContent;

export type LearningTestPlayerQuestion =
  | SingleChoiceContent
  | MultipleChoicePlayerContent
  | TextQuestionContent
  | GapsPlayerContent
  | MatchingPlayerContent;

export type LearningTestPlayerContent = {
  readonly schemaVersion: 1;
  readonly title: string;
  readonly description: string;
  readonly groups: LearningTestPlayerGroup[];
};

export type LearningTestPlayerGroup = {
  readonly groupId: string;
  readonly title: string;
  readonly instruction: LearningDocument;
  readonly material: LearningDocument;
  readonly questions: LearningTestPlayerQuestion[];
};
