import type { SingleChoiceAnswer, SingleChoiceResult } from './single-choice.types';
import type { TextAnswer, TextAnswerResult } from './text-answer.types';
import type { MultipleChoiceAnswer, MultipleChoiceResult } from './multiple-choice.types';

export type LearningQuestionAnswer = SingleChoiceAnswer | MultipleChoiceAnswer | TextAnswer;
export type LearningQuestionResult = SingleChoiceResult | MultipleChoiceResult | TextAnswerResult;
