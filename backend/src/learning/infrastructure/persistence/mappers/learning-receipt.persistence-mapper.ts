import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';

const openingSchema = z.object({ openingId: z.string().min(1) }).strict();
const topicOpeningSchema = z.object({ topicVersionId: z.string().min(1) }).strict();
const submissionSchema = z.object({ attemptId: z.string().min(1) }).strict();
const publicationSchema = z
  .object({ testId: z.string().min(1), versionNumber: z.number().int().positive() })
  .strict();
const visibilitySchema = z
  .object({
    testId: z.string().min(1),
    visibility: z.enum(LEARNING_TEST_VISIBILITY),
    accessRevision: z.number().int().nonnegative(),
  })
  .strict();
const topicVisibilitySchema = z
  .object({
    topicId: z.string().min(1),
    visibility: z.enum(LEARNING_TEST_VISIBILITY),
    accessRevision: z.number().int().nonnegative(),
  })
  .strict();

function parseReceipt<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
  return parsed.data;
}
export const parseLearningOpeningReceiptOutcome = (input: unknown) =>
  parseReceipt(openingSchema, input);
export const parseLearningTopicOpeningReceiptOutcome = (input: unknown) =>
  parseReceipt(topicOpeningSchema, input);
export const parseLearningSubmissionReceiptOutcome = (input: unknown) =>
  parseReceipt(submissionSchema, input);
export const parseLearningPublicationReceiptOutcome = (input: unknown) =>
  parseReceipt(publicationSchema, input);
export const parseLearningVisibilityReceiptOutcome = (input: unknown) =>
  parseReceipt(visibilitySchema, input);
export const parseLearningTopicVisibilityReceiptOutcome = (input: unknown) =>
  parseReceipt(topicVisibilitySchema, input);
