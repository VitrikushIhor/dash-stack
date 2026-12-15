import { InternalErrorException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../../domain/enums/learning-english-level';
import type { OpenedLearningTopic } from '../../../application/dto/player/opened-learning-topic';
import {
  LEARNING_TOPIC_PLAYER_EXERCISE_STATUS,
  type LearningTopicPlayerExercise,
} from '../../../application/dto/player/learning-topic-player-content';
import { LEARNING_TOPIC_DRAFT_SCHEMA_VERSION } from '../../../domain/topics/learning-topic-schema-version';
import { parseLearningMaterialDocument } from '../../../application/validation/learning-material-document.schema';

const topicVersionSchema = z
  .object({
    id: z.string().min(1),
    schemaVersion: z.literal(LEARNING_TOPIC_DRAFT_SCHEMA_VERSION),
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

type StoredTopicExercise = z.infer<typeof topicVersionSchema>['exercises'][number];

// An exercise that left the topic, was deleted or belongs to a restricted lineage keeps its
// slot but exposes no metadata.
function isHiddenExercise(testVersion: StoredTopicExercise['testVersion'], topicId: string) {
  const { test } = testVersion;
  if (test.deletedAt !== null || test.topicId !== topicId) return true;
  return test.lineage.restrictions.length > 0;
}

function toPlayerExercise(
  { testId, position, testVersion }: StoredTopicExercise,
  topicId: string,
): LearningTopicPlayerExercise {
  if (isHiddenExercise(testVersion, topicId)) {
    return {
      testId,
      position,
      status: LEARNING_TOPIC_PLAYER_EXERCISE_STATUS.RESTRICTED,
      title: null,
      description: null,
      englishLevel: null,
      versionNumber: null,
    };
  }
  return {
    testId,
    position,
    status: LEARNING_TOPIC_PLAYER_EXERCISE_STATUS.AVAILABLE,
    title: testVersion.title,
    description: testVersion.description,
    englishLevel: parseEnglishLevel(testVersion.englishLevel),
    versionNumber: testVersion.versionNumber,
  };
}

export function toOpenedLearningTopicFromPersistence(
  topicId: string,
  input: unknown,
  viewerCanEdit: boolean,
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
        schemaVersion: LEARNING_TOPIC_DRAFT_SCHEMA_VERSION,
        title: parsed.data.title,
        description: parsed.data.description,
        englishLevel: parseEnglishLevel(parsed.data.englishLevel),
        materials: parseLearningMaterialDocument(parsed.data.materials),
        exercises: parsed.data.exercises.map((exercise) => toPlayerExercise(exercise, topicId)),
      },
      viewerCanEdit,
    };
  } catch (error: unknown) {
    if (error instanceof InternalErrorException) throw error;
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
  }
}
