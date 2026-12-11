import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import type { LearningQuestionResult } from '../../../domain/questions/learning-question-answer.types';
import { GAP_MODE } from '../../../domain/enums/gap-mode';

const evaluationSchema = z
  .object({
    score: z
      .object({
        earnedPoints: z.number().int().nonnegative(),
        maxPoints: z.number().int().positive(),
        percentage: z.number().int().min(0).max(100),
      })
      .strict(),
    questions: z.array(
      z.discriminatedUnion('kind', [
        z
          .object({
            questionId: z.string().min(1),
            kind: z.literal(QUESTION_TYPE.SINGLE_CHOICE),
            selectedOptionId: z.string().nullable(),
            correctOptionId: z.string().min(1),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
          })
          .strict(),
        z
          .object({
            questionId: z.string().min(1),
            kind: z.literal(QUESTION_TYPE.MULTIPLE_CHOICE),
            selectedOptionIds: z.array(z.string().min(1)),
            correctOptionIds: z.array(z.string().min(1)),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
          })
          .strict(),
        z
          .object({
            questionId: z.string().min(1),
            kind: z.literal(QUESTION_TYPE.TEXT),
            text: z.string().nullable(),
            acceptedAnswers: z.array(z.string()),
            isCorrect: z.boolean(),
            earnedPoints: z.union([z.literal(0), z.literal(1)]),
            maxPoints: z.literal(1),
          })
          .strict(),
        z
          .object({
            questionId: z.string().min(1),
            kind: z.literal(QUESTION_TYPE.GAPS),
            gaps: z.array(
              z.discriminatedUnion('mode', [
                z
                  .object({
                    gapId: z.string().min(1),
                    mode: z.literal(GAP_MODE.TEXT),
                    text: z.string().nullable(),
                    acceptedAnswers: z.array(z.string()),
                    isCorrect: z.boolean(),
                    earnedPoints: z.union([z.literal(0), z.literal(1)]),
                    maxPoints: z.literal(1),
                  })
                  .strict(),
                z
                  .object({
                    gapId: z.string().min(1),
                    mode: z.literal(GAP_MODE.SELECT),
                    selectedOptionId: z.string().nullable(),
                    correctOptionId: z.string().min(1),
                    isCorrect: z.boolean(),
                    earnedPoints: z.union([z.literal(0), z.literal(1)]),
                    maxPoints: z.literal(1),
                  })
                  .strict(),
              ]),
            ),
            earnedPoints: z.number().int().nonnegative(),
            maxPoints: z.number().int().positive(),
          })
          .strict(),
        z
          .object({
            questionId: z.string().min(1),
            kind: z.literal(QUESTION_TYPE.MATCHING),
            pairs: z.array(
              z
                .object({
                  leftId: z.string().min(1),
                  selectedRightId: z.string().min(1).nullable(),
                  correctRightId: z.string().min(1),
                  isCorrect: z.boolean(),
                  earnedPoints: z.union([z.literal(0), z.literal(1)]),
                  maxPoints: z.literal(1),
                })
                .strict(),
            ),
            earnedPoints: z.number().int().nonnegative(),
            maxPoints: z.number().int().positive(),
          })
          .strict(),
      ]),
    ),
  })
  .strict();

export function parseStoredLearningAttemptEvaluation(input: unknown) {
  const parsed = evaluationSchema.safeParse(input);
  if (!parsed.success) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT);
  }
  return {
    score: parsed.data.score,
    questions: parsed.data.questions.map((question): LearningQuestionResult => {
      if (question.kind === QUESTION_TYPE.SINGLE_CHOICE) {
        if (question.selectedOptionId === undefined || question.earnedPoints === undefined) {
          throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT);
        }
        return {
          questionId: question.questionId,
          kind: question.kind,
          selectedOptionId: question.selectedOptionId,
          correctOptionId: question.correctOptionId,
          isCorrect: question.isCorrect,
          earnedPoints: question.earnedPoints,
          maxPoints: question.maxPoints,
        };
      }
      if (question.kind === QUESTION_TYPE.MULTIPLE_CHOICE) {
        return {
          questionId: question.questionId,
          kind: question.kind,
          selectedOptionIds: question.selectedOptionIds,
          correctOptionIds: question.correctOptionIds,
          isCorrect: question.isCorrect,
          earnedPoints: question.earnedPoints,
          maxPoints: question.maxPoints,
        };
      }
      if (question.kind === QUESTION_TYPE.GAPS) {
        return {
          questionId: question.questionId,
          kind: question.kind,
          gaps: question.gaps.map((gap) =>
            gap.mode === GAP_MODE.TEXT
              ? {
                  gapId: gap.gapId,
                  mode: gap.mode,
                  text: gap.text ?? null,
                  acceptedAnswers: gap.acceptedAnswers,
                  isCorrect: gap.isCorrect,
                  earnedPoints: gap.earnedPoints ?? 0,
                  maxPoints: gap.maxPoints,
                }
              : {
                  gapId: gap.gapId,
                  mode: gap.mode,
                  selectedOptionId: gap.selectedOptionId ?? null,
                  correctOptionId: gap.correctOptionId,
                  isCorrect: gap.isCorrect,
                  earnedPoints: gap.earnedPoints ?? 0,
                  maxPoints: gap.maxPoints,
                },
          ),
          earnedPoints: question.earnedPoints,
          maxPoints: question.maxPoints,
        };
      }
      if (question.kind === QUESTION_TYPE.MATCHING) {
        return {
          questionId: question.questionId,
          kind: question.kind,
          pairs: question.pairs.map((pair) => ({
            leftId: pair.leftId,
            selectedRightId: pair.selectedRightId ?? null,
            correctRightId: pair.correctRightId,
            isCorrect: pair.isCorrect,
            earnedPoints: pair.earnedPoints ?? 0,
            maxPoints: pair.maxPoints,
          })),
          earnedPoints: question.earnedPoints,
          maxPoints: question.maxPoints,
        };
      }
      if (question.text === undefined || question.earnedPoints === undefined) {
        throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT);
      }
      return {
        questionId: question.questionId,
        kind: question.kind,
        text: question.text,
        acceptedAnswers: question.acceptedAnswers,
        isCorrect: question.isCorrect,
        earnedPoints: question.earnedPoints,
        maxPoints: question.maxPoints,
      };
    }),
  };
}

export function toPrismaJson(value: unknown): Prisma.InputJsonValue {
  if (value === null) return null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map(toPrismaJson);
  if (typeof value === 'object') {
    if (Object.prototype.toString.call(value) !== '[object Object]') {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT);
    }
    const entries: [string, Prisma.InputJsonValue][] = [];
    for (const [key, nested] of Object.entries(value)) {
      entries.push([key, toPrismaJson(nested)]);
    }
    return Object.fromEntries(entries);
  }
  throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_ATTEMPT);
}
