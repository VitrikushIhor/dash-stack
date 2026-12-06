import { InternalErrorException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../../domain/enums/learning-english-level';
import type { OpenedLearningTopic } from '../../../application/dto/opened-learning-topic';
import { parseLearningMaterialDocument } from '../../../application/validation/learning-material-document.schema';

const topicVersionSchema = z
  .object({
    id: z.string().min(1),
    schemaVersion: z.literal(1),
    versionNumber: z.number().int().positive(),
    title: z.string(),
    description: z.string(),
    englishLevel: z.string().nullable(),
    materials: z.unknown(),
    exercises: z.array(
      z
        .object({
          testId: z.string().min(1),
          position: z.number().int().nonnegative(),
          testVersion: z
            .object({
              versionNumber: z.number().int().positive(),
              title: z.string(),
              description: z.string(),
              englishLevel: z.string().nullable(),
              test: z
                .object({
                  deletedAt: z.date().nullable(),
                  topicId: z.string().nullable(),
                  lineage: z.object({
                    restrictions: z.array(z.object({ caseId: z.string() }).strict()),
                  }),
                })
                .strict(),
            })
            .strict(),
        })
        .strict(),
    ),
  })
  .strict();

function parseEnglishLevel(value: string | null): (typeof LEARNING_ENGLISH_LEVELS)[number] | null {
  if (value === null) return null;
  const level = LEARNING_ENGLISH_LEVELS.find((candidate) => candidate === value);
  if (level === undefined)
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
  return level;
}

export function toOpenedLearningTopicFromPersistence(
  topicId: string,
  input: unknown,
): OpenedLearningTopic {
  const parsed = topicVersionSchema.safeParse(input);
  if (!parsed.success) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
  }

  try {
    return {
      topicId,
      versionNumber: parsed.data.versionNumber,
      content: {
        schemaVersion: 1,
        title: parsed.data.title,
        description: parsed.data.description,
        englishLevel: parseEnglishLevel(parsed.data.englishLevel),
        materials: parseLearningMaterialDocument(parsed.data.materials),
        exercises: parsed.data.exercises.map(({ testId, position, testVersion }) => {
          const restricted =
            testVersion.test.deletedAt !== null ||
            testVersion.test.topicId !== topicId ||
            testVersion.test.lineage.restrictions.length > 0;
          return {
            testId,
            position,
            status: restricted ? 'RESTRICTED' : 'AVAILABLE',
            title: restricted ? null : testVersion.title,
            description: restricted ? null : testVersion.description,
            englishLevel: restricted ? null : parseEnglishLevel(testVersion.englishLevel),
            versionNumber: restricted ? null : testVersion.versionNumber,
          };
        }),
      },
    };
  } catch (error: unknown) {
    if (error instanceof InternalErrorException) throw error;
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
  }
}
