import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { PrismaService } from 'nestjs-prisma';
import type {
  LearningTopicCatalogReaderPort,
  LearningTopicCatalogSearch,
  LearningTopicCatalogPage,
} from '../../../application/ports/catalog/learning-topic-catalog.reader.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../../domain/enums/learning-english-level';
import {
  LEARNING_TOPIC_CATALOG_LEVEL_FILTER,
  LEARNING_TOPIC_CATALOG_LIMITS,
  LEARNING_TOPIC_CATALOG_SORT,
} from '../../../domain/topics/learning-topic-catalog-search';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';

const topicCatalogRowSchema = z
  .object({
    topic_id: z.string().nullable(),
    title: z.string().nullable(),
    description: z.string().nullable(),
    english_level: z.string().nullable(),
    published_at: z.date().nullable(),
    page_open_count: z.bigint().nullable(),
    total_count: z.bigint(),
  })
  .strict();

const topicCatalogRowsSchema = z.array(topicCatalogRowSchema);

type TopicCatalogRow = z.infer<typeof topicCatalogRowSchema>;

type TopicCatalogPageRow = TopicCatalogRow & {
  readonly topic_id: string;
  readonly title: string;
  readonly description: string;
  readonly published_at: Date;
  readonly page_open_count: bigint;
};

// The totals row joins an empty page as nulls, so only complete rows are topics.
function isTopicRow(row: TopicCatalogRow): row is TopicCatalogPageRow {
  return [row.topic_id, row.title, row.description, row.published_at, row.page_open_count].every(
    (value) => value !== null,
  );
}

function englishLevelFilter(englishLevel: LearningTopicCatalogSearch['englishLevel']): Prisma.Sql {
  if (englishLevel === null) return Prisma.empty;
  if (englishLevel === LEARNING_TOPIC_CATALOG_LEVEL_FILTER.NONE) {
    return Prisma.sql`AND topic."english_level" IS NULL`;
  }
  return Prisma.sql`AND topic."english_level" = ${englishLevel}`;
}

function searchFilters(input: LearningTopicCatalogSearch) {
  const search =
    input.search.length === 0
      ? Prisma.empty
      : Prisma.sql`AND (POSITION(LOWER(${input.search}) IN LOWER(topic."title")) > 0
          OR POSITION(LOWER(${input.search}) IN LOWER(topic."description")) > 0)`;
  return Prisma.sql`${search} ${englishLevelFilter(input.englishLevel)}`;
}

function sortClause(sort: LearningTopicCatalogSearch['sort']): Prisma.Sql {
  switch (sort) {
    case LEARNING_TOPIC_CATALOG_SORT.MOST_VIEWED:
      return Prisma.sql`topic."page_open_count" DESC, topic."published_at" DESC, topic."topic_id" ASC`;
    case LEARNING_TOPIC_CATALOG_SORT.TITLE:
      return Prisma.sql`LOWER(topic."title") ASC, topic."topic_id" ASC`;
    case LEARNING_TOPIC_CATALOG_SORT.NEWEST:
      return Prisma.sql`topic."published_at" DESC, topic."topic_id" ASC`;
  }
}

function toSafeCount(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_CATALOG_ENTRY);
  }
  return Number(value);
}

@Injectable()
export class PrismaLearningTopicCatalogReader implements LearningTopicCatalogReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async searchTopics(input: LearningTopicCatalogSearch): Promise<LearningTopicCatalogPage> {
    const filters = searchFilters(input);
    const orderBy = sortClause(input.sort);
    const offset = (input.page - LEARNING_TOPIC_CATALOG_LIMITS.FIRST_PAGE) * input.pageSize;
    const rawRows: unknown = await this.prisma.$queryRaw`
      WITH eligible_topics AS MATERIALIZED (
        SELECT
          topic."id" AS topic_id,
          topic_version."title",
          topic_version."description",
          topic_version."english_level",
          topic."published_at",
          topic."page_open_count"
        FROM "learning_topics" AS topic
        INNER JOIN "learning_topic_versions" AS topic_version
          ON topic_version."id" = topic."current_version_id"
          AND topic_version."topic_id" = topic."id"
        WHERE topic."visibility" = ${LEARNING_TEST_VISIBILITY.PUBLIC}
          AND topic."owner_user_id" IS NOT NULL
          AND topic."published_at" IS NOT NULL
          AND topic."deleted_at" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "learning_topic_restrictions" AS restriction
            WHERE restriction."topic_id" = topic."id"
              AND restriction."lifted_at" IS NULL
          )
      ), filtered_topics AS MATERIALIZED (
        SELECT topic.*
        FROM eligible_topics AS topic
        WHERE TRUE ${filters}
      ), totals AS (
        SELECT COUNT(*) AS total_count FROM filtered_topics
      )
      SELECT
        page."topic_id",
        page."title",
        page."description",
        page."english_level",
        page."published_at",
        page."page_open_count",
        totals."total_count"
      FROM totals
      LEFT JOIN LATERAL (
        SELECT ranked.*
        FROM (
          SELECT topic.*, ROW_NUMBER() OVER (ORDER BY ${orderBy}) AS ordinal
          FROM filtered_topics AS topic
        ) AS ranked
        ORDER BY ranked.ordinal
        LIMIT ${input.pageSize}
        OFFSET ${offset}
      ) AS page ON TRUE
      ORDER BY page.ordinal NULLS LAST
    `;
    const parsedRows = topicCatalogRowsSchema.safeParse(rawRows);
    if (!parsedRows.success) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_CATALOG_ENTRY);
    }

    const firstRow = parsedRows.data[0];
    const totalCount = toSafeCount(firstRow?.total_count ?? 0n);
    const items = parsedRows.data.filter(isTopicRow).map((row) => {
      const englishLevel = LEARNING_ENGLISH_LEVELS.find((level) => level === row.english_level);
      if (row.english_level !== null && englishLevel === undefined) {
        throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_CATALOG_ENTRY);
      }
      return {
        topicId: row.topic_id,
        title: row.title,
        description: row.description,
        englishLevel: englishLevel ?? null,
        publishedAt: row.published_at,
        pageOpenCount: toSafeCount(row.page_open_count),
      };
    });

    return { items, totalCount, page: input.page, pageSize: input.pageSize };
  }
}
