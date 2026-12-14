import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import type { LearningQuestionAnswer } from '../../../domain/questions/learning-question-answer.types';
import { parseSingleChoiceAnswer } from './single-choice-answer.schema';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { parseTextAnswer } from './text-answer.schema';
import { parseMultipleChoiceAnswer } from './multiple-choice-answer.schema';
import { parseGapsAnswer } from './gaps-answer.schema';
import { parseMatchingAnswer } from './matching-answer.schema';

const MAX_ANSWERS = 100;

export function parseLearningTestAnswers(input: unknown): readonly LearningQuestionAnswer[] {
  if (!Array.isArray(input)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWERS_ARRAY);
  }

  if (input.length > MAX_ANSWERS) {
    throw new BadRequestException(LEARNING_ERRORS.TOO_MANY_ANSWERS(MAX_ANSWERS));
  }

  return input.map((answer) => {
    const record = z.record(z.string(), z.unknown()).safeParse(answer);
    if (record.success && record.data.kind === QUESTION_TYPE.TEXT) return parseTextAnswer(answer);
    if (record.success && record.data.kind === QUESTION_TYPE.MULTIPLE_CHOICE) {
      return parseMultipleChoiceAnswer(answer);
    }
    if (record.success && record.data.kind === QUESTION_TYPE.GAPS) {
      return parseGapsAnswer(answer);
    }
    if (record.success && record.data.kind === QUESTION_TYPE.MATCHING) {
      return parseMatchingAnswer(answer);
    }
    return parseSingleChoiceAnswer(answer);
  });
}
