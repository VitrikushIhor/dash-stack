import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { PrismaService } from 'nestjs-prisma';
import type {
  LearningTopicCatalogReaderPort,
  LearningTopicCatalogSearch,
  LearningTopicCatalogPage,
} from '../../application/ports/learning-topic-catalog.reader.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../domain/enums/learning-english-level';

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

function searchFilters(input: LearningTopicCatalogSearch) {
  const search =
    input.search.length === 0
      ? Prisma.empty
      : Prisma.sql`AND (POSITION(LOWER(${input.search}) IN LOWER(topic_version."title")) > 0
          OR POSITION(LOWER(${input.search}) IN LOWER(topic_version."description")) > 0)`;
  const englishLevel =
    input.englishLevel === null
      ? Prisma.empty
      : input.englishLevel === 'NONE'
        ? Prisma.sql`AND topic_version."english_level" IS NULL`
        : Prisma.sql`AND topic_version."english_level" = ${input.englishLevel}`;
  return Prisma.sql`${search} ${englishLevel}`;
}

function sortClause(sort: LearningTopicCatalogSearch['sort']): Prisma.Sql {
  if (sort === 'MOST_VIEWED') {
    return Prisma.sql`topic."page_open_count" DESC, topic."published_at" DESC, topic."id" ASC`;
  }
  if (sort === 'TITLE') {
    return Prisma.sql`LOWER(topic_version."title") ASC, topic."id" ASC`;
  }
  return Prisma.sql`topic."published_at" DESC, topic."id" ASC`;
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
    const offset = (input.page - 1) * input.pageSize;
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
        WHERE topic."visibility" = 'PUBLIC'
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
    const items = parsedRows.data.flatMap((row) => {
      if (
        row.topic_id === null ||
        row.title === null ||
        row.description === null ||
        row.published_at === null ||
        row.page_open_count === null
      ) {
        return [];
      }
      const englishLevel = LEARNING_ENGLISH_LEVELS.find((level) => level === row.english_level);
      if (row.english_level !== null && englishLevel === undefined) {
        throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_CATALOG_ENTRY);
      }
      return [
        {
          topicId: row.topic_id,
          title: row.title,
          description: row.description,
          englishLevel: englishLevel ?? null,
          publishedAt: row.published_at,
          pageOpenCount: toSafeCount(row.page_open_count),
        },
      ];
    });

    return { items, totalCount, page: input.page, pageSize: input.pageSize };
  }
}
