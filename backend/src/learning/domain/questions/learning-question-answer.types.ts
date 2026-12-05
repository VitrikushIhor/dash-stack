import type { SingleChoiceAnswer, SingleChoiceResult } from './single-choice.types';
import type { TextAnswer, TextAnswerResult } from './text-answer.types';

export type LearningQuestionAnswer = SingleChoiceAnswer | TextAnswer;
export type LearningQuestionResult = SingleChoiceResult | TextAnswerResult;
