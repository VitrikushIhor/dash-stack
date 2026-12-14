import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import type { MultipleChoiceDraftContent } from '../../../domain/questions/multiple-choice.types';
import { CHOICE_LIMITS } from '../../../domain/questions/choice-limits';
import { parseLearningDocument } from '../learning-document.schema';
import { isPersistableText } from '../is-persistable-text';
import { z } from 'zod';

const identifierSchema = z.string().refine((value) => value.trim().length > 0);

const multipleChoiceDraftSchema = z
  .object({
    questionId: identifierSchema,
    kind: z.literal(QUESTION_TYPE.MULTIPLE_CHOICE),
    prompt: z.unknown(),
    configuration: z
      .object({
        options: z
          .array(z.object({ optionId: identifierSchema, label: z.unknown() }).strict())
          .max(CHOICE_LIMITS.MAX_OPTIONS),
      })
      .strict(),
    solution: z
      .object({ correctOptionIds: z.array(identifierSchema).max(CHOICE_LIMITS.MAX_OPTIONS) })
      .strict(),
    explanation: z.unknown(),
  })
  .strict();

export function parseMultipleChoiceDraft(input: unknown): MultipleChoiceDraftContent {
  const parsed = multipleChoiceDraftSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MULTIPLE_CHOICE_DRAFT);
  }
  if (
    !isPersistableText(parsed.data.questionId) ||
    parsed.data.configuration.options.some((option) => !isPersistableText(option.optionId))
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }

  const options = parsed.data.configuration.options;
  const optionIds = new Set(options.map((option) => option.optionId));
  if (optionIds.size !== options.length) {
    throw new BadRequestException(LEARNING_ERRORS.OPTION_IDS_MUST_BE_UNIQUE);
  }

  const correctIds = new Set(parsed.data.solution.correctOptionIds);
  if (correctIds.size !== parsed.data.solution.correctOptionIds.length) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_IDS_MUST_BE_UNIQUE);
  }
  if (parsed.data.solution.correctOptionIds.some((id) => !optionIds.has(id))) {
    throw new BadRequestException(LEARNING_ERRORS.CORRECT_OPTION_IDS_MUST_REFERENCE_OPTIONS);
  }

  return {
    questionId: parsed.data.questionId,
    kind: parsed.data.kind,
    prompt: parseLearningDocument(parsed.data.prompt),
    configuration: {
      options: options.map((option) => ({
        optionId: option.optionId,
        label: parseLearningDocument(option.label),
      })),
    },
    solution: { correctOptionIds: [...parsed.data.solution.correctOptionIds] },
    explanation: parseLearningDocument(parsed.data.explanation),
  };
}
