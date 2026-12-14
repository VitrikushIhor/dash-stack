import { BadRequestException, InternalErrorException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type {
  LearningTestDraftContent,
  PublishedLearningTestContent,
} from '../../../domain/tests/learning-test-content.types';
import { parseLearningTestDraft } from '../../../application/validation/authoring/learning-test-draft.schema';
import { publishLearningTestContent } from '../../../domain/tests/publish-learning-test-content';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';

const persistedTestContentSchema = z
  .object({
    schemaVersion: z.number().int(),
    title: z.string(),
    description: z.string(),
    groups: z.array(
      z
        .object({
          groupKey: z.string(),
          title: z.string(),
          instruction: z.unknown(),
          material: z.unknown(),
          questions: z.array(
            z
              .object({
                questionKey: z.string(),
                kind: z.string(),
                prompt: z.unknown(),
                configuration: z.unknown(),
                solution: z.unknown(),
                explanation: z.unknown(),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
  })
  .strict();

const persistedTestVersionSchema = persistedTestContentSchema.extend({ id: z.string().min(1) });
const persistedChoiceConfigurationSchema = z.object({ options: z.array(z.unknown()) }).strict();
const persistedGapsConfigurationSchema = z.object({ gaps: z.array(z.unknown()) }).strict();
const persistedMatchingConfigurationSchema = z
  .object({ left: z.array(z.unknown()), right: z.array(z.unknown()) })
  .strict();

export type PersistedLearningTestVersion = {
  readonly id: string;
  readonly content: PublishedLearningTestContent;
};

export function toLearningTestDraftContentFromPersistence(
  input: unknown,
  invalidStoredContentError: string = LEARNING_ERRORS.INVALID_STORED_TEST_DRAFT,
): LearningTestDraftContent {
  const parsed = persistedTestContentSchema.safeParse(input);
  if (!parsed.success) {
    throw new InternalErrorException(invalidStoredContentError);
  }

  try {
    return parseLearningTestDraft({
      schemaVersion: parsed.data.schemaVersion,
      title: parsed.data.title,
      description: parsed.data.description,
      groups: parsed.data.groups.map((group) => ({
        groupId: group.groupKey,
        title: group.title,
        instruction: group.instruction,
        material: group.material,
        questions: group.questions.map((question) => {
          const common = {
            questionId: question.questionKey,
            kind: question.kind,
            prompt: question.prompt,
            solution: question.solution,
            explanation: question.explanation,
          };
          if (question.kind === QUESTION_TYPE.TEXT) {
            return { ...common, configuration: question.configuration };
          }
          if (question.kind === QUESTION_TYPE.SINGLE_CHOICE) {
            const configuration = persistedChoiceConfigurationSchema.safeParse(
              question.configuration,
            );
            if (!configuration.success) {
              throw new InternalErrorException(invalidStoredContentError);
            }
            return { ...common, options: configuration.data.options };
          }
          if (question.kind === QUESTION_TYPE.MULTIPLE_CHOICE) {
            const configuration = persistedChoiceConfigurationSchema.safeParse(
              question.configuration,
            );
            if (!configuration.success) {
              throw new InternalErrorException(invalidStoredContentError);
            }
            return {
              ...common,
              configuration: { options: configuration.data.options },
            };
          }
          if (question.kind === QUESTION_TYPE.GAPS) {
            const configuration = persistedGapsConfigurationSchema.safeParse(
              question.configuration,
            );
            if (!configuration.success) {
              throw new InternalErrorException(invalidStoredContentError);
            }
            return { ...common, configuration: configuration.data };
          }
          if (question.kind === QUESTION_TYPE.MATCHING) {
            const configuration = persistedMatchingConfigurationSchema.safeParse(
              question.configuration,
            );
            if (!configuration.success) {
              throw new InternalErrorException(invalidStoredContentError);
            }
            return { ...common, configuration: configuration.data };
          }
          throw new InternalErrorException(invalidStoredContentError);
        }),
      })),
    });
  } catch (error: unknown) {
    if (error instanceof InternalErrorException) throw error;
    if (error instanceof BadRequestException) {
      throw new InternalErrorException(invalidStoredContentError);
    }
    throw error;
  }
}

export function toPublishedLearningTestVersionFromPersistence(
  input: unknown,
): PersistedLearningTestVersion {
  const parsed = persistedTestVersionSchema.safeParse(input);
  if (!parsed.success) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_VERSION);
  }

  const draft = toLearningTestDraftContentFromPersistence(
    {
      schemaVersion: parsed.data.schemaVersion,
      title: parsed.data.title,
      description: parsed.data.description,
      groups: parsed.data.groups,
    },
    LEARNING_ERRORS.INVALID_STORED_TEST_VERSION,
  );

  try {
    return { id: parsed.data.id, content: publishLearningTestContent(draft) };
  } catch (error: unknown) {
    if (error instanceof BadRequestException) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_VERSION);
    }
    throw error;
  }
}
