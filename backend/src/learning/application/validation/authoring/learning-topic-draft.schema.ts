import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { countTextGraphemes } from '../../../domain/documents/count-text-graphemes';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../../domain/enums/learning-english-level';
import { LEARNING_TOPIC_CONTENT_LIMITS } from '../../../domain/topics/learning-topic-content-limits';
import { LEARNING_TOPIC_DRAFT_SCHEMA_VERSION } from '../../../domain/topics/learning-topic-schema-version';
import type { LearningTopicDraftContent } from '../../../domain/topics/learning-topic-content.types';
import { isPersistableText } from '../is-persistable-text';
import {
  countLearningMaterialGraphemes,
  parseLearningMaterialDocument,
} from '../learning-material-document.schema';

const topicDraftSchema = z
  .object({
    schemaVersion: z.literal(LEARNING_TOPIC_DRAFT_SCHEMA_VERSION),
    title: z.string(),
    description: z.string(),
    englishLevel: z.string().nullable(),
    materials: z.unknown(),
  })
  .strict();

export function parseLearningTopicDraft(input: unknown): LearningTopicDraftContent {
  const parsed = topicDraftSchema.safeParse(input);
  if (!parsed.success) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_DRAFT);
  }

  const englishLevel =
    parsed.data.englishLevel === null
      ? null
      : (LEARNING_ENGLISH_LEVELS.find((level) => level === parsed.data.englishLevel) ?? null);
  if (parsed.data.englishLevel !== null && englishLevel === null) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_TOPIC_LEVEL);
  }

  if (!isPersistableText(parsed.data.title) || !isPersistableText(parsed.data.description)) {
    throw new BadRequestException(LEARNING_ERRORS.TEXT_CONTAINS_UNSUPPORTED_UNICODE);
  }

  if (countTextGraphemes(parsed.data.title) > LEARNING_TOPIC_CONTENT_LIMITS.TITLE_GRAPHEMES) {
    throw new BadRequestException(LEARNING_ERRORS.TOPIC_TITLE_LIMIT_EXCEEDED);
  }
  if (
    countTextGraphemes(parsed.data.description) >
    LEARNING_TOPIC_CONTENT_LIMITS.DESCRIPTION_GRAPHEMES
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TOPIC_DESCRIPTION_LIMIT_EXCEEDED);
  }

  const materials = parseLearningMaterialDocument(parsed.data.materials);
  if (
    countLearningMaterialGraphemes(materials) > LEARNING_TOPIC_CONTENT_LIMITS.MATERIALS_GRAPHEMES
  ) {
    throw new BadRequestException(LEARNING_ERRORS.TOPIC_MATERIALS_LIMIT_EXCEEDED);
  }

  return {
    schemaVersion: parsed.data.schemaVersion,
    title: parsed.data.title,
    description: parsed.data.description,
    englishLevel,
    materials,
  };
}
