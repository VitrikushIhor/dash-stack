import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../../domain/enums/learning-test-copy-snapshot';
import { LEARNING_ENGLISH_LEVELS } from '../../../domain/enums/learning-english-level';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import {
  LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER,
  LEARNING_TEST_COPY_SOURCE_LIMITS,
  LEARNING_TEST_COPY_SOURCE_SORT,
} from '../../../domain/tests/learning-test-copy-source-search';
import type {
  LearningTestCopySourceReaderPort,
  LearningTestCopySourceSearch,
  LearningTestCopySourcesPage,
} from '../../../application/ports/catalog/learning-test-copy-source.reader.port';

// The totals row is always returned; when the page is empty its page columns are null.
const resultRowSchema = z
  .object({
    test_id: z.string().nullable(),
    snapshot: z.enum(LEARNING_TEST_COPY_SNAPSHOT).nullable(),
    revision: z.number().int().nullable(),
    title: z.string().nullable(),
    description: z.string().nullable(),
    english_level: z.string().nullable(),
    is_owned_by_actor: z.boolean().nullable(),
    total_count: z.bigint(),
  })
  .strict();

const pageRowSchema = z.object({
  test_id: z.string(),
  snapshot: z.enum(LEARNING_TEST_COPY_SNAPSHOT),
  revision: z.number().int(),
  title: z.string(),
  description: z.string(),
  english_level: z.string().nullable(),
  is_owned_by_actor: z.boolean(),
});

const resultRowsSchema = z.array(resultRowSchema);

type PageRow = z.infer<typeof pageRowSchema>;

function levelFilter(englishLevel: LearningTestCopySourceSearch['englishLevel']): Prisma.Sql {
  if (englishLevel === null) return Prisma.empty;
  if (englishLevel === LEARNING_TEST_COPY_SOURCE_LEVEL_FILTER.NONE) {
    return Prisma.sql`AND source.english_level IS NULL`;
  }
  return Prisma.sql`AND source.english_level = ${englishLevel}`;
}

function textFilter(search: string): Prisma.Sql {
  if (search.length === 0) return Prisma.empty;
  return Prisma.sql`AND (POSITION(LOWER(${search}) IN LOWER(source.title)) > 0
    OR POSITION(LOWER(${search}) IN LOWER(source.description)) > 0)`;
}

function searchFilters(input: LearningTestCopySourceSearch): Prisma.Sql {
  return Prisma.sql`${textFilter(input.search)} ${levelFilter(input.englishLevel)}`;
}

function invalidCopySource(): InternalErrorException {
  return new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_COPY_SOURCE);
}

function toPageRows(rows: readonly z.infer<typeof resultRowSchema>[]): PageRow[] {
  return rows
    .filter((row) => row.test_id !== null)
    .map((row) => {
      const parsed = pageRowSchema.safeParse(row);
      if (!parsed.success) throw invalidCopySource();
      return parsed.data;
    });
}

function sortClause(sort: LearningTestCopySourceSearch['sort']): Prisma.Sql {
  if (sort === LEARNING_TEST_COPY_SOURCE_SORT.MOST_VIEWED) {
    return Prisma.sql`source.page_open_count DESC, source.source_published_at DESC NULLS LAST,
      source.test_created_at DESC, source.test_id ASC, source.snapshot ASC`;
  }
  if (sort === LEARNING_TEST_COPY_SOURCE_SORT.TITLE) {
    return Prisma.sql`LOWER(source.title) ASC, source.test_id ASC, source.snapshot ASC`;
  }
  return Prisma.sql`source.source_published_at DESC NULLS LAST, source.test_created_at DESC,
    source.test_id ASC, source.snapshot ASC`;
}

@Injectable()
export class PrismaLearningTestCopySourceReader implements LearningTestCopySourceReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async searchCopySources(
    input: LearningTestCopySourceSearch,
  ): Promise<LearningTestCopySourcesPage> {
    const filters = searchFilters(input);
    const orderBy = sortClause(input.sort);
    const offset = (input.page - LEARNING_TEST_COPY_SOURCE_LIMITS.FIRST_PAGE) * input.pageSize;
    const rawRows: unknown = await this.prisma.$queryRaw`
      WITH copy_sources AS (
        SELECT
          test."id" AS test_id,
          ${LEARNING_TEST_COPY_SNAPSHOT.DRAFT}::text AS snapshot,
          draft."revision" AS revision,
          draft."title" AS title,
          draft."description" AS description,
          draft."english_level" AS english_level,
          TRUE AS is_owned_by_actor,
          test."published_at" AS source_published_at,
          test."created_at" AS test_created_at,
          test."page_open_count" AS page_open_count
        FROM "learning_tests" AS test
        INNER JOIN "learning_test_drafts" AS draft ON draft."test_id" = test."id"
        WHERE test."owner_user_id" = ${input.actorUserId}
          AND test."deleted_at" IS NULL
          AND test."topic_id" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "learning_test_restrictions" AS restriction
            WHERE restriction."lineage_id" = test."lineage_id"
              AND restriction."lifted_at" IS NULL
          )

        UNION ALL

        SELECT
          test."id" AS test_id,
          ${LEARNING_TEST_COPY_SNAPSHOT.PUBLISHED}::text AS snapshot,
          version."version_number" AS revision,
          version."title" AS title,
          version."description" AS description,
          version."english_level" AS english_level,
          test."owner_user_id" = ${input.actorUserId} AS is_owned_by_actor,
          test."published_at" AS source_published_at,
          test."created_at" AS test_created_at,
          test."page_open_count" AS page_open_count
        FROM "learning_tests" AS test
        INNER JOIN "learning_test_versions" AS version
          ON version."id" = test."current_version_id"
          AND version."test_id" = test."id"
        WHERE test."deleted_at" IS NULL
          AND test."topic_id" IS NULL
          AND test."published_at" IS NOT NULL
          AND (
            test."owner_user_id" = ${input.actorUserId}
            OR (
              test."owner_user_id" IS NOT NULL
              AND test."visibility" = ${LEARNING_TEST_VISIBILITY.PUBLIC}
            )
          )
          AND NOT EXISTS (
            SELECT 1 FROM "learning_test_restrictions" AS restriction
            WHERE restriction."lineage_id" = test."lineage_id"
              AND restriction."lifted_at" IS NULL
          )
      ), filtered_sources AS MATERIALIZED (
        SELECT source.*
        FROM copy_sources AS source
        WHERE TRUE ${filters}
      ), totals AS (
        SELECT COUNT(*) AS total_count FROM filtered_sources
      )
      SELECT
        page."test_id",
        page."snapshot",
        page."revision",
        page."title",
        page."description",
        page."english_level",
        page."is_owned_by_actor",
        totals."total_count"
      FROM totals
      LEFT JOIN LATERAL (
        SELECT ranked.*
        FROM (
          SELECT source.*, ROW_NUMBER() OVER (ORDER BY ${orderBy}) AS ordinal
          FROM filtered_sources AS source
        ) AS ranked
        ORDER BY ranked.ordinal
        LIMIT ${input.pageSize}
        OFFSET ${offset}
      ) AS page ON TRUE
      ORDER BY page.ordinal NULLS LAST
    `;
    const parsedRows = resultRowsSchema.safeParse(rawRows);
    if (!parsedRows.success) throw invalidCopySource();

    const totalCount = this.toSafeCount(parsedRows.data[0]?.total_count ?? 0n);
    const items = toPageRows(parsedRows.data).map((row) => ({
      testId: row.test_id,
      snapshot: row.snapshot,
      revision: row.revision,
      title: row.title,
      description: row.description,
      englishLevel: this.parseEnglishLevel(row.english_level),
      isOwnedByActor: row.is_owned_by_actor,
    }));

    return { items, totalCount, page: input.page, pageSize: input.pageSize };
  }

  private parseEnglishLevel(value: string | null) {
    if (value === null) return null;
    const level = LEARNING_ENGLISH_LEVELS.find((candidate) => candidate === value);
    if (level) return level;
    throw invalidCopySource();
  }

  private toSafeCount(count: bigint): number {
    if (count > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw invalidCopySource();
    }
    return Number(count);
  }
}
