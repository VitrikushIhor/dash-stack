import { BadRequestException } from '@common/exceptions/domain.exception';
import { type SingleChoiceAnswer } from '../../domain/questions/single-choice.types';
import { parseSingleChoiceAnswer } from './single-choice-answer.schema';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

const MAX_ANSWERS = 100;

export function parseLearningTestAnswers(input: unknown): readonly SingleChoiceAnswer[] {
  if (!Array.isArray(input)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_ANSWERS_ARRAY);
  }

  if (input.length > MAX_ANSWERS) {
    throw new BadRequestException(LEARNING_ERRORS.TOO_MANY_ANSWERS(MAX_ANSWERS));
  }

  return input.map((answer) => parseSingleChoiceAnswer(answer));
}
