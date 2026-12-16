import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import type { LearningTestPlayerContent } from '../../../application/dto/player/learning-test-player-content';
import {
  gapLearningDocumentSchema,
  learningDocumentSchema,
} from '../../../application/validation/learning-document.schema';
import { MATCHING_LIMITS } from '../../../domain/questions/matching.types';
import { CHOICE_LIMITS } from '../../../domain/questions/choice-limits';
import { GAPS_LIMITS } from '../../../domain/questions/gaps.types';
import { GAP_MODE } from '../../../domain/enums/gap-mode';

const identifierSchema = z.string().min(1);
const optionSchema = z
  .object({ optionId: identifierSchema, label: learningDocumentSchema })
  .strict();
const matchingElementSchema = z
  .object({ elementId: identifierSchema, label: learningDocumentSchema })
  .strict();
const gapDefinitionSchema = z.discriminatedUnion('mode', [
  z.object({ gapId: identifierSchema, mode: z.literal(GAP_MODE.TEXT) }).strict(),
  z
    .object({
      gapId: identifierSchema,
      mode: z.literal(GAP_MODE.SELECT),
      options: z.array(optionSchema).max(CHOICE_LIMITS.MAX_OPTIONS),
    })
    .strict(),
]);

const playerQuestionSchema = z.discriminatedUnion('kind', [
  z
    .object({
      questionId: identifierSchema,
      kind: z.literal(QUESTION_TYPE.SINGLE_CHOICE),
      prompt: learningDocumentSchema,
      options: z.array(optionSchema).max(CHOICE_LIMITS.MAX_OPTIONS),
    })
    .strict(),
  z
    .object({
      questionId: identifierSchema,
      kind: z.literal(QUESTION_TYPE.MULTIPLE_CHOICE),
      prompt: learningDocumentSchema,
      options: z.array(optionSchema).max(CHOICE_LIMITS.MAX_OPTIONS),
    })
    .strict(),
  z
    .object({
      questionId: identifierSchema,
      kind: z.literal(QUESTION_TYPE.TEXT),
      prompt: learningDocumentSchema,
    })
    .strict(),
  z
    .object({
      questionId: identifierSchema,
      kind: z.literal(QUESTION_TYPE.GAPS),
      prompt: gapLearningDocumentSchema,
      configuration: z
        .object({ gaps: z.array(gapDefinitionSchema).max(GAPS_LIMITS.MAX_GAPS) })
        .strict(),
    })
    .strict(),
  z
    .object({
      questionId: identifierSchema,
      kind: z.literal(QUESTION_TYPE.MATCHING),
      prompt: learningDocumentSchema,
      configuration: z
        .object({
          left: z.array(matchingElementSchema).max(MATCHING_LIMITS.MAX_PAIRS),
          right: z.array(matchingElementSchema).max(MATCHING_LIMITS.MAX_PAIRS),
        })
        .strict(),
    })
    .strict(),
]);

const playerContentSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string(),
    description: z.string(),
    groups: z
      .array(
        z
          .object({
            groupId: identifierSchema,
            title: z.string(),
            instruction: learningDocumentSchema,
            material: learningDocumentSchema,
            questions: z.array(playerQuestionSchema).max(100),
          })
          .strict(),
      )
      .max(20),
  })
  .strict()
  .superRefine((content, context) => {
    let totalQuestions = 0;
    const groupIds = new Set<string>();
    const questionIds = new Set<string>();

    for (const [groupIndex, group] of content.groups.entries()) {
      if (groupIds.has(group.groupId)) {
        context.addIssue({ code: 'custom', path: ['groups', groupIndex, 'groupId'] });
      }
      groupIds.add(group.groupId);
      totalQuestions += group.questions.length;

      for (const [questionIndex, question] of group.questions.entries()) {
        if (questionIds.has(question.questionId)) {
          context.addIssue({
            code: 'custom',
            path: ['groups', groupIndex, 'questions', questionIndex, 'questionId'],
          });
        }
        questionIds.add(question.questionId);

        if (question.kind !== QUESTION_TYPE.MATCHING) continue;
        const leftIds = question.configuration.left.map(({ elementId }) => elementId);
        const rightIds = question.configuration.right.map(({ elementId }) => elementId);
        const rightIdSet = new Set(rightIds);
        if (
          leftIds.length !== rightIds.length ||
          new Set(leftIds).size !== leftIds.length ||
          new Set(rightIds).size !== rightIds.length ||
          leftIds.some((elementId) => rightIdSet.has(elementId))
        ) {
          context.addIssue({
            code: 'custom',
            path: ['groups', groupIndex, 'questions', questionIndex, 'configuration'],
          });
        }
      }
    }

    if (totalQuestions > 100) {
      context.addIssue({ code: 'custom', path: ['groups'] });
    }
  });

export function parseStoredLearningTestPlayerContent(input: unknown): LearningTestPlayerContent {
  const parsed = playerContentSchema.safeParse(input);
  if (!parsed.success) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT);
  }
  return {
    schemaVersion: parsed.data.schemaVersion,
    title: parsed.data.title,
    description: parsed.data.description,
    groups: parsed.data.groups.map((group) => ({
      groupId: group.groupId,
      title: group.title,
      instruction: group.instruction,
      material: group.material,
      questions: group.questions.map((question) => {
        switch (question.kind) {
          case QUESTION_TYPE.SINGLE_CHOICE:
          case QUESTION_TYPE.MULTIPLE_CHOICE:
            return {
              questionId: question.questionId,
              kind: question.kind,
              prompt: question.prompt,
              options: question.options.map((option) => ({
                optionId: option.optionId,
                label: option.label,
              })),
            };
          case QUESTION_TYPE.TEXT:
            return {
              questionId: question.questionId,
              kind: question.kind,
              prompt: question.prompt,
            };
          case QUESTION_TYPE.GAPS:
            return {
              questionId: question.questionId,
              kind: question.kind,
              prompt: question.prompt,
              configuration: {
                gaps: question.configuration.gaps.map((gap) =>
                  gap.mode === GAP_MODE.TEXT
                    ? { gapId: gap.gapId, mode: gap.mode }
                    : {
                        gapId: gap.gapId,
                        mode: gap.mode,
                        options: gap.options.map((option) => ({
                          optionId: option.optionId,
                          label: option.label,
                        })),
                      },
                ),
              },
            };
          case QUESTION_TYPE.MATCHING:
            return {
              questionId: question.questionId,
              kind: question.kind,
              prompt: question.prompt,
              configuration: {
                left: question.configuration.left.map((element) => ({
                  elementId: element.elementId,
                  label: element.label,
                })),
                right: question.configuration.right.map((element) => ({
                  elementId: element.elementId,
                  label: element.label,
                })),
              },
            };
        }
      }),
    })),
  };
}
