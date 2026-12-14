import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { PrismaService } from 'nestjs-prisma';
import type {
  LearningOwnedTopicLibraryPage,
  LearningOwnedTopicLibraryReaderPort,
  LearningOwnedTopicLibrarySearch,
} from '../../../application/ports/catalog/learning-owned-topic-library.reader.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../../domain/enums/learning-english-level';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import { LEARNING_TOPIC_LIBRARY_LIMITS } from '../../../domain/topics/learning-topic-library';

const libraryRowSchema = z
  .object({
    topic_id: z.string().nullable(),
    title: z.string().nullable(),
    description: z.string().nullable(),
    english_level: z.string().nullable(),
    visibility: z.string().nullable(),
    published_at: z.date().nullable(),
    updated_at: z.date().nullable(),
    page_open_count: z.bigint().nullable(),
    total_count: z.bigint(),
  })
  .strict();

const libraryRowsSchema = z.array(libraryRowSchema);
const englishLevelSchema = z.enum(LEARNING_ENGLISH_LEVELS).nullable();
const visibilitySchema = z.enum(LEARNING_TEST_VISIBILITY);

type LibraryRow = z.infer<typeof libraryRowSchema>;

type LibraryPageRow = LibraryRow & {
  readonly topic_id: string;
  readonly title: string;
  readonly description: string;
  readonly updated_at: Date;
  readonly page_open_count: bigint;
};

// The totals row joins an empty page as nulls, so only complete rows are topics.
function isLibraryRow(row: LibraryRow): row is LibraryPageRow {
  return [row.topic_id, row.title, row.description, row.updated_at, row.page_open_count].every(
    (value) => value !== null,
  );
}

function toSafeCount(value: bigint): number {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_LIBRARY_ENTRY);
  }
  return Number(value);
}

@Injectable()
export class PrismaLearningOwnedTopicLibraryReader implements LearningOwnedTopicLibraryReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async searchOwnedTopics(
    input: LearningOwnedTopicLibrarySearch,
  ): Promise<LearningOwnedTopicLibraryPage> {
    const offset = (input.page - LEARNING_TOPIC_LIBRARY_LIMITS.FIRST_PAGE) * input.pageSize;
    const rawRows: unknown = await this.prisma.$queryRaw`
      WITH eligible_topics AS MATERIALIZED (
        SELECT
          topic."id" AS topic_id,
          COALESCE(draft."title", version."title", '') AS title,
          COALESCE(draft."description", version."description", '') AS description,
          CASE
            WHEN draft."topic_id" IS NULL THEN version."english_level"
            ELSE draft."english_level"
          END AS english_level,
          topic."visibility",
          topic."published_at",
          GREATEST(topic."updated_at", COALESCE(draft."updated_at", topic."updated_at")) AS updated_at,
          topic."page_open_count"
        FROM "learning_topics" AS topic
        LEFT JOIN "learning_topic_drafts" AS draft
          ON draft."topic_id" = topic."id"
        LEFT JOIN "learning_topic_versions" AS version
          ON version."id" = topic."current_version_id"
          AND version."topic_id" = topic."id"
        WHERE topic."owner_user_id" = ${input.actorUserId}
          AND topic."deleted_at" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "learning_topic_restrictions" AS restriction
            WHERE restriction."topic_id" = topic."id"
              AND restriction."lifted_at" IS NULL
          )
      ), totals AS (
        SELECT COUNT(*) AS total_count FROM eligible_topics
      )
      SELECT
        page."topic_id",
        page."title",
        page."description",
        page."english_level",
        page."visibility",
        page."published_at",
        page."updated_at",
        page."page_open_count",
        totals."total_count"
      FROM totals
      LEFT JOIN LATERAL (
        SELECT ranked.*
        FROM (
          SELECT topic.*, ROW_NUMBER() OVER (
            ORDER BY topic."updated_at" DESC, topic."topic_id" ASC
          ) AS ordinal
          FROM eligible_topics AS topic
        ) AS ranked
        ORDER BY ranked.ordinal
        LIMIT ${input.pageSize}
        OFFSET ${offset}
      ) AS page ON TRUE
      ORDER BY page.ordinal NULLS LAST
    `;
    const parsed = libraryRowsSchema.safeParse(rawRows);
    if (!parsed.success) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_LIBRARY_ENTRY);
    }

    const totalCount = toSafeCount(parsed.data[0]?.total_count ?? 0n);
    const items = parsed.data.filter(isLibraryRow).map((row) => {
      const englishLevel = englishLevelSchema.safeParse(row.english_level);
      const visibility = visibilitySchema.safeParse(row.visibility);
      if (!englishLevel.success || !visibility.success) {
        throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_LIBRARY_ENTRY);
      }
      return {
        topicId: row.topic_id,
        title: row.title,
        description: row.description,
        englishLevel: englishLevel.data,
        visibility: visibility.data,
        publishedAt: row.published_at,
        updatedAt: row.updated_at,
        pageOpenCount: toSafeCount(row.page_open_count),
      };
    });

    return { items, totalCount, page: input.page, pageSize: input.pageSize };
  }
}
