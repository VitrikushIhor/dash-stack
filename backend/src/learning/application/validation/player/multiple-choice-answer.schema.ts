import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import type { MultipleChoiceAnswer } from '../../../domain/questions/multiple-choice.types';
import { CHOICE_LIMITS } from '../../../domain/questions/choice-limits';
import { z } from 'zod';

const multipleChoiceAnswerSchema = z
  .object({
    questionId: z.string().min(1),
    kind: z.literal(QUESTION_TYPE.MULTIPLE_CHOICE),
    selectedOptionIds: z.array(z.string().min(1)).max(CHOICE_LIMITS.MAX_OPTIONS),
  })
  .strict()
  .superRefine((answer, context) => {
    if (new Set(answer.selectedOptionIds).size !== answer.selectedOptionIds.length) {
      context.addIssue({ code: 'custom', message: LEARNING_ERRORS.INVALID_MULTIPLE_CHOICE_ANSWER });
    }
  });

export function parseMultipleChoiceAnswer(input: unknown): MultipleChoiceAnswer {
  const parsed = multipleChoiceAnswerSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MULTIPLE_CHOICE_ANSWER);
  }
  return parsed.data;
}
