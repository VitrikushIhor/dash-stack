import type { SingleChoiceAnswer, SingleChoiceResult } from './single-choice.types';
import type { TextAnswer, TextAnswerResult } from './text-answer.types';
import type { MultipleChoiceAnswer, MultipleChoiceResult } from './multiple-choice.types';
import type { GapsAnswer, GapsResult } from './gaps.types';

export type LearningQuestionAnswer =
  | SingleChoiceAnswer
  | MultipleChoiceAnswer
  | TextAnswer
  | GapsAnswer;
export type LearningQuestionResult =
  | SingleChoiceResult
  | MultipleChoiceResult
  | TextAnswerResult
  | GapsResult;
