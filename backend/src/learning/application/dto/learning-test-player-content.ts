import { LearningDocument } from '../../domain/documents/learning-document.types';
import { SingleChoiceContent } from '../../domain/questions/single-choice.types';
import { TextQuestionContent } from '../../domain/questions/text-answer.types';
import type {
  MultipleChoiceContent,
  MultipleChoiceOption,
} from '../../domain/questions/multiple-choice.types';

export type MultipleChoicePlayerContent = {
  readonly questionId: string;
  readonly kind: MultipleChoiceContent['kind'];
  readonly prompt: LearningDocument;
  readonly options: readonly MultipleChoiceOption[];
};

export type LearningTestPlayerQuestion =
  SingleChoiceContent | MultipleChoicePlayerContent | TextQuestionContent;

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
