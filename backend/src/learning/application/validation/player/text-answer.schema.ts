import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { countTextGraphemes } from '../../../domain/documents/count-text-graphemes';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { TEXT_ANSWER_LIMITS, type TextAnswer } from '../../../domain/questions/text-answer.types';
import { isPersistableText } from '../is-persistable-text';

const textAnswerSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_TYPE.TEXT),
    text: z.string(),
  })
  .strict();

export function parseTextAnswer(input: unknown): TextAnswer {
  const parsed = textAnswerSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TEXT_ANSWER);
  }
  if (!isPersistableText(parsed.data.text)) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }
  if (countTextGraphemes(parsed.data.text) > TEXT_ANSWER_LIMITS.MAX_ANSWER_GRAPHEMES) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_ANSWER_LENGTH_LIMIT_EXCEEDED);
  }

  return parsed.data;
}
