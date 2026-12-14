import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { countTextGraphemes } from '../../../domain/documents/count-text-graphemes';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import {
  TEXT_ANSWER_LIMITS,
  type TextQuestionDraftContent,
} from '../../../domain/questions/text-answer.types';
import { parseLearningDocument } from '../learning-document.schema';
import { isPersistableText } from '../is-persistable-text';

const identifierSchema = z.string().refine((value) => value.trim().length > 0);

const textQuestionDraftSchema = z
  .object({
    questionId: identifierSchema,
    kind: z.literal(QUESTION_TYPE.TEXT),
    prompt: z.unknown(),
    configuration: z.object({}).strict(),
    solution: z.object({ acceptedAnswers: z.array(z.string()) }).strict(),
    explanation: z.unknown(),
  })
  .strict();

export function parseTextQuestionDraft(input: unknown): TextQuestionDraftContent {
  if (hasTooManyAcceptedAnswers(input)) {
    throw new BadRequestException(LEARNING_ERRORS.TOO_MANY_TEXT_ACCEPTED_ANSWERS);
  }

  const parsed = textQuestionDraftSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TEXT_QUESTION_DRAFT);
  }

  const acceptedAnswers = parsed.data.solution.acceptedAnswers;
  if (!isPersistableText(parsed.data.questionId)) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }
  if (acceptedAnswers.some((answer) => !isPersistableText(answer))) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }
  if (
    acceptedAnswers.some(
      (answer) => countTextGraphemes(answer) > TEXT_ANSWER_LIMITS.MAX_ANSWER_GRAPHEMES,
    )
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_ANSWER_LENGTH_LIMIT_EXCEEDED);
  }

  return {
    questionId: parsed.data.questionId,
    kind: parsed.data.kind,
    prompt: parseLearningDocument(parsed.data.prompt),
    configuration: {},
    solution: { acceptedAnswers: [...acceptedAnswers] },
    explanation: parseLearningDocument(parsed.data.explanation),
  };
}

function hasTooManyAcceptedAnswers(input: unknown): boolean {
  if (!isRecord(input) || !isRecord(input.solution)) return false;
  const acceptedAnswers = input.solution.acceptedAnswers;
  return (
    Array.isArray(acceptedAnswers) &&
    acceptedAnswers.length > TEXT_ANSWER_LIMITS.MAX_ACCEPTED_ANSWERS
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
