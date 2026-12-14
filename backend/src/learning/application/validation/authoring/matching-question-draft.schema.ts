import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import {
  MATCHING_LIMITS,
  type MatchingDraftContent,
} from '../../../domain/questions/matching.types';
import { isPersistableText } from '../is-persistable-text';
import { parseLearningDocument } from '../learning-document.schema';

const identifierSchema = z.string().refine((value) => value.trim().length > 0);
const matchingElementSchema = z
  .object({ elementId: identifierSchema, label: z.unknown() })
  .strict();

const matchingDraftSchema = z
  .object({
    questionId: identifierSchema,
    kind: z.literal(QUESTION_TYPE.MATCHING),
    prompt: z.unknown(),
    configuration: z
      .object({
        left: z.array(matchingElementSchema).max(MATCHING_LIMITS.MAX_PAIRS),
        right: z.array(matchingElementSchema).max(MATCHING_LIMITS.MAX_PAIRS),
      })
      .strict(),
    solution: z
      .object({
        pairs: z
          .array(z.object({ leftId: identifierSchema, rightId: identifierSchema }).strict())
          .max(MATCHING_LIMITS.MAX_PAIRS),
      })
      .strict(),
    explanation: z.unknown(),
  })
  .strict();

export function parseMatchingQuestionDraft(input: unknown): MatchingDraftContent {
  const parsed = matchingDraftSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
  }

  const { left, right } = parsed.data.configuration;
  if (
    !isPersistableText(parsed.data.questionId) ||
    [...left, ...right].some((element) => !isPersistableText(element.elementId))
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }

  const leftIds = uniqueIds(left.map(({ elementId }) => elementId));
  const rightIds = uniqueIds(right.map(({ elementId }) => elementId));
  if (leftIds === null || rightIds === null) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
  }
  if ([...leftIds].some((elementId) => rightIds.has(elementId))) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
  }

  const assignedLeftIds = new Set<string>();
  const assignedRightIds = new Set<string>();
  for (const pair of parsed.data.solution.pairs) {
    if (
      !leftIds.has(pair.leftId) ||
      !rightIds.has(pair.rightId) ||
      assignedLeftIds.has(pair.leftId) ||
      assignedRightIds.has(pair.rightId)
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MATCHING_QUESTION_DRAFT);
    }
    assignedLeftIds.add(pair.leftId);
    assignedRightIds.add(pair.rightId);
  }

  return {
    questionId: parsed.data.questionId,
    kind: parsed.data.kind,
    prompt: parseLearningDocument(parsed.data.prompt),
    configuration: {
      left: left.map((element) => ({
        elementId: element.elementId,
        label: parseLearningDocument(element.label),
      })),
      right: right.map((element) => ({
        elementId: element.elementId,
        label: parseLearningDocument(element.label),
      })),
    },
    solution: { pairs: parsed.data.solution.pairs.map((pair) => ({ ...pair })) },
    explanation: parseLearningDocument(parsed.data.explanation),
  };
}

function uniqueIds(ids: readonly string[]): Set<string> | null {
  const unique = new Set(ids);
  return unique.size === ids.length ? unique : null;
}
