import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { countTextGraphemes } from '../../../domain/documents/count-text-graphemes';
import { GAPS_LIMITS, type GapsAnswer } from '../../../domain/questions/gaps.types';
import { TEXT_ANSWER_LIMITS } from '../../../domain/questions/text-answer.types';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { isPersistableText } from '../is-persistable-text';
import { GAP_MODE } from '../../../domain/enums/gap-mode';

const gapAnswerSchema = z
  .discriminatedUnion('mode', [
    z
      .object({
        gapId: z.string().min(1),
        mode: z.literal(GAP_MODE.TEXT),
        text: z.string(),
      })
      .strict(),
    z
      .object({
        gapId: z.string().min(1),
        mode: z.literal(GAP_MODE.SELECT),
        selectedOptionId: z.string().min(1).nullable(),
      })
      .strict(),
  ])
  .transform((answer): GapsAnswer['gaps'][number] =>
    answer.mode === GAP_MODE.TEXT
      ? { gapId: answer.gapId, mode: GAP_MODE.TEXT, text: answer.text }
      : {
          gapId: answer.gapId,
          mode: GAP_MODE.SELECT,
          selectedOptionId: answer.selectedOptionId ?? null,
        },
  );

const gapsAnswerSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_TYPE.GAPS),
    gaps: z.array(gapAnswerSchema).max(GAPS_LIMITS.MAX_GAPS),
  })
  .strict()
  .superRefine((answer, context) => {
    if (new Set(answer.gaps.map((gap) => gap.gapId)).size !== answer.gaps.length) {
      context.addIssue({ code: 'custom', message: 'Gap answers must have unique IDs.' });
    }
    answer.gaps.forEach((gap, index) => {
      if (
        gap.mode === GAP_MODE.TEXT &&
        countTextGraphemes(gap.text) > TEXT_ANSWER_LIMITS.MAX_ANSWER_GRAPHEMES
      ) {
        context.addIssue({
          code: 'custom',
          path: ['gaps', index, 'text'],
          message: 'Gap answer exceeds the 500 character limit.',
        });
      }
    });
  });

export function parseGapsAnswer(input: unknown): GapsAnswer {
  const parsed = gapsAnswerSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_ANSWER);
  }
  if (parsed.data.gaps.some((gap) => gap.mode === GAP_MODE.TEXT && !isPersistableText(gap.text))) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }
  return parsed.data;
}
