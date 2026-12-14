import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { MATCHING_LIMITS, type MatchingAnswer } from '../../../domain/questions/matching.types';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';

const matchingAnswerSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_TYPE.MATCHING),
    pairs: z
      .array(z.object({ leftId: z.string().min(1), rightId: z.string().min(1) }).strict())
      .max(MATCHING_LIMITS.MAX_PAIRS),
  })
  .strict()
  .superRefine((answer, context) => {
    const leftIds = new Set<string>();
    const rightIds = new Set<string>();
    answer.pairs.forEach((pair, index) => {
      if (leftIds.has(pair.leftId)) {
        context.addIssue({
          code: 'custom',
          path: ['pairs', index, 'leftId'],
          message: 'Matching answer left IDs must be unique.',
        });
      }
      if (rightIds.has(pair.rightId)) {
        context.addIssue({
          code: 'custom',
          path: ['pairs', index, 'rightId'],
          message: 'Matching answer right IDs must be unique.',
        });
      }
      leftIds.add(pair.leftId);
      rightIds.add(pair.rightId);
    });
  });

export function parseMatchingAnswer(input: unknown): MatchingAnswer {
  const parsed = matchingAnswerSchema.safeParse(input);
  if (!parsed.success) throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_ANSWER);
  return parsed.data;
}
