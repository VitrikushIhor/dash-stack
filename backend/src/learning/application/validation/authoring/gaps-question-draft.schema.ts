import { BadRequestException } from '../../../../common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { extractDocumentGapIds } from '../../../domain/documents/extract-document-text';
import { countTextGraphemes } from '../../../domain/documents/count-text-graphemes';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import { GAPS_LIMITS, type GapsDraftContent } from '../../../domain/questions/gaps.types';
import { CHOICE_LIMITS } from '../../../domain/questions/choice-limits';
import { TEXT_ANSWER_LIMITS } from '../../../domain/questions/text-answer.types';
import { isPersistableText } from '../is-persistable-text';
import { parseLearningDocument } from '../learning-document.schema';
import { GAP_MODE } from '../../../domain/enums/gap-mode';

const identifierSchema = z.string().refine((value) => value.trim().length > 0);
const gapOptionSchema = z.object({ optionId: identifierSchema, label: z.unknown() }).strict();

const gapDefinitionSchema = z.discriminatedUnion('mode', [
  z.object({ gapId: identifierSchema, mode: z.literal(GAP_MODE.TEXT) }).strict(),
  z
    .object({
      gapId: identifierSchema,
      mode: z.literal(GAP_MODE.SELECT),
      options: z.array(gapOptionSchema).max(CHOICE_LIMITS.MAX_OPTIONS),
    })
    .strict(),
]);

const gapSolutionSchema = z.discriminatedUnion('mode', [
  z
    .object({
      gapId: identifierSchema,
      mode: z.literal(GAP_MODE.TEXT),
      acceptedAnswers: z.array(z.string()).max(TEXT_ANSWER_LIMITS.MAX_ACCEPTED_ANSWERS),
    })
    .strict(),
  z
    .object({
      gapId: identifierSchema,
      mode: z.literal(GAP_MODE.SELECT),
      correctOptionId: identifierSchema.nullable(),
    })
    .strict(),
]);

const gapsQuestionDraftSchema = z
  .object({
    questionId: identifierSchema,
    kind: z.literal(QUESTION_TYPE.GAPS),
    prompt: z.unknown(),
    configuration: z
      .object({ gaps: z.array(gapDefinitionSchema).max(GAPS_LIMITS.MAX_GAPS) })
      .strict(),
    solution: z.object({ gaps: z.array(gapSolutionSchema).max(GAPS_LIMITS.MAX_GAPS) }).strict(),
    explanation: z.unknown(),
  })
  .strict();

export function parseGapsQuestionDraft(input: unknown): GapsDraftContent {
  const parsed = gapsQuestionDraftSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
  }

  const questionId = parsed.data.questionId;
  if (!isPersistableText(questionId)) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }
  for (const gap of parsed.data.configuration.gaps) {
    if (!isPersistableText(gap.gapId)) {
      throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
    }
    if (gap.mode === GAP_MODE.SELECT) {
      for (const option of gap.options) {
        if (!isPersistableText(option.optionId)) {
          throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
        }
      }
    }
  }
  for (const solution of parsed.data.solution.gaps) {
    if (
      !isPersistableText(solution.gapId) ||
      (solution.mode === GAP_MODE.TEXT &&
        solution.acceptedAnswers.some((answer) => !isPersistableText(answer)))
    ) {
      throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
    }
    if (
      solution.mode === GAP_MODE.TEXT &&
      solution.acceptedAnswers.some(
        (answer) => countTextGraphemes(answer) > TEXT_ANSWER_LIMITS.MAX_ANSWER_GRAPHEMES,
      )
    ) {
      throw new BadRequestException(LEARNING_ERRORS.TEXT_ANSWER_LENGTH_LIMIT_EXCEEDED);
    }
  }

  const prompt = parseLearningDocument(parsed.data.prompt, { allowGapNodes: true });
  const explanation = parseLearningDocument(parsed.data.explanation);
  const gapsById = new Map<string, (typeof parsed.data.configuration.gaps)[number]>();
  for (const gap of parsed.data.configuration.gaps) {
    if (gapsById.has(gap.gapId)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
    }
    gapsById.set(gap.gapId, gap);
    if (gap.mode === GAP_MODE.SELECT) {
      const optionIds = gap.options.map((option) => option.optionId);
      if (new Set(optionIds).size !== optionIds.length) {
        throw new BadRequestException(LEARNING_ERRORS.OPTION_IDS_MUST_BE_UNIQUE);
      }
    }
  }

  const promptGapIds = extractDocumentGapIds(prompt);
  const definitionIds = [...gapsById.keys()];
  if (new Set(promptGapIds).size !== promptGapIds.length || !sameIds(promptGapIds, definitionIds)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
  }

  const solutionIds = new Set<string>();
  const solutions = parsed.data.solution.gaps.map((solution) => {
    const definition = gapsById.get(solution.gapId);
    if (
      definition === undefined ||
      definition.mode !== solution.mode ||
      solutionIds.has(solution.gapId)
    ) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
    }
    solutionIds.add(solution.gapId);
    if (solution.mode === GAP_MODE.SELECT) {
      if (
        definition.mode !== GAP_MODE.SELECT ||
        (solution.correctOptionId !== null &&
          !definition.options.some((option) => option.optionId === solution.correctOptionId))
      ) {
        throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
      }
      return {
        gapId: solution.gapId,
        mode: solution.mode,
        correctOptionId: solution.correctOptionId,
      };
    }
    return {
      gapId: solution.gapId,
      mode: solution.mode,
      acceptedAnswers: [...solution.acceptedAnswers],
    };
  });
  if (!sameIds([...solutionIds], definitionIds)) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_GAPS_QUESTION_DRAFT);
  }

  const gaps = parsed.data.configuration.gaps.map((gap) => {
    if (gap.mode === GAP_MODE.TEXT) return { ...gap };
    return {
      ...gap,
      options: gap.options.map((option) => ({
        optionId: option.optionId,
        label: parseLearningDocument(option.label),
      })),
    };
  });

  return {
    questionId,
    kind: parsed.data.kind,
    prompt,
    configuration: { gaps },
    solution: { gaps: solutions },
    explanation,
  };
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id) => right.includes(id));
}
