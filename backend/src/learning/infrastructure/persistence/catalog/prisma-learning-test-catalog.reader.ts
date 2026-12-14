import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { PrismaService } from 'nestjs-prisma';
import type {
  LearningTestCatalogPage,
  LearningTestCatalogReaderPort,
  LearningTestCatalogSearch,
} from '../../../application/ports/catalog/learning-test-catalog.reader.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../../domain/enums/learning-english-level';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import {
  LEARNING_TEST_CATALOG_LEVEL_FILTER,
  LEARNING_TEST_CATALOG_LIMITS,
  LEARNING_TEST_CATALOG_SORT,
} from '../../../domain/tests/learning-test-catalog-search';

const testCatalogRowSchema = z
  .object({
    test_id: z.string().nullable(),
    title: z.string().nullable(),
    description: z.string().nullable(),
    english_level: z.string().nullable(),
    published_at: z.date().nullable(),
    page_open_count: z.bigint().nullable(),
    total_count: z.bigint(),
  })
  .strict();

const testCatalogRowsSchema = z.array(testCatalogRowSchema);

type TestCatalogRow = z.infer<typeof testCatalogRowSchema>;

type TestCatalogPageRow = TestCatalogRow & {
  readonly test_id: string;
  readonly title: string;
  readonly description: string;
  readonly published_at: Date;
  readonly page_open_count: bigint;
};

// The totals row joins an empty page as nulls, so only complete rows are tests.
function isTestRow(row: TestCatalogRow): row is TestCatalogPageRow {
  return [row.test_id, row.title, row.description, row.published_at, row.page_open_count].every(
    (value) => value !== null,
  );
}

function englishLevelFilter(englishLevel: LearningTestCatalogSearch['englishLevel']): Prisma.Sql {
  if (englishLevel === null) return Prisma.empty;
  if (englishLevel === LEARNING_TEST_CATALOG_LEVEL_FILTER.NONE) {
    return Prisma.sql`AND test."english_level" IS NULL`;
  }
  return Prisma.sql`AND test."english_level" = ${englishLevel}`;
}

function searchFilters(input: LearningTestCatalogSearch) {
  const search =
    input.search.length === 0
      ? Prisma.empty
      : Prisma.sql`AND (POSITION(LOWER(${input.search}) IN LOWER(test."title")) > 0
          OR POSITION(LOWER(${input.search}) IN LOWER(test."description")) > 0)`;
  return Prisma.sql`${search} ${englishLevelFilter(input.englishLevel)}`;
}

function sortClause(sort: LearningTestCatalogSearch['sort']): Prisma.Sql {
  switch (sort) {
    case LEARNING_TEST_CATALOG_SORT.MOST_VIEWED:
      return Prisma.sql`test."page_open_count" DESC, test."published_at" DESC, test."test_id" ASC`;
    case LEARNING_TEST_CATALOG_SORT.TITLE:
      return Prisma.sql`LOWER(test."title") ASC, test."test_id" ASC`;
    case LEARNING_TEST_CATALOG_SORT.NEWEST:
      return Prisma.sql`test."published_at" DESC, test."test_id" ASC`;
  }
}

@Injectable()
export class PrismaLearningTestCatalogReader implements LearningTestCatalogReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async searchTests(input: LearningTestCatalogSearch): Promise<LearningTestCatalogPage> {
    const filters = searchFilters(input);
    const orderBy = sortClause(input.sort);
    const offset = (input.page - LEARNING_TEST_CATALOG_LIMITS.FIRST_PAGE) * input.pageSize;
    const rawRows: unknown = await this.prisma.$queryRaw`
      WITH eligible_tests AS MATERIALIZED (
        SELECT
          test."id" AS test_id,
          test_version."title",
          test_version."description",
          test_version."english_level",
          test."published_at",
          test."page_open_count"
        FROM "learning_tests" AS test
        INNER JOIN "learning_test_versions" AS test_version
          ON test_version."id" = test."current_version_id"
          AND test_version."test_id" = test."id"
        WHERE test."visibility" = ${LEARNING_TEST_VISIBILITY.PUBLIC}
          AND test."owner_user_id" IS NOT NULL
          AND test."published_at" IS NOT NULL
          AND test."deleted_at" IS NULL
          AND test."topic_id" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "learning_test_restrictions" AS restriction
            WHERE restriction."lineage_id" = test."lineage_id"
              AND restriction."lifted_at" IS NULL
          )
      ), filtered_tests AS MATERIALIZED (
        SELECT test.*
        FROM eligible_tests AS test
        WHERE TRUE ${filters}
      ), totals AS (
        SELECT COUNT(*) AS total_count FROM filtered_tests
      )
      SELECT
        page."test_id",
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
          SELECT test.*, ROW_NUMBER() OVER (ORDER BY ${orderBy}) AS ordinal
          FROM filtered_tests AS test
        ) AS ranked
        ORDER BY ranked.ordinal
        LIMIT ${input.pageSize}
        OFFSET ${offset}
      ) AS page ON TRUE
      ORDER BY page.ordinal NULLS LAST
    `;
    const parsedRows = testCatalogRowsSchema.safeParse(rawRows);
    if (!parsedRows.success) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_CATALOG_ENTRY);
    }

    const firstRow = parsedRows.data[0];
    const totalCount = this.toSafeCount(firstRow?.total_count ?? 0n);
    const items = parsedRows.data.filter(isTestRow).map((row) => ({
      testId: row.test_id,
      title: row.title,
      description: row.description,
      englishLevel: this.parseEnglishLevel(row.english_level),
      publishedAt: row.published_at,
      pageOpenCount: this.toSafeCount(row.page_open_count),
    }));

    return { items, totalCount, page: input.page, pageSize: input.pageSize };
  }

  private parseEnglishLevel(value: string | null) {
    if (value === null) return null;
    const level = LEARNING_ENGLISH_LEVELS.find((candidate) => candidate === value);
    if (level) return level;
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_CATALOG_ENTRY);
  }

  private toSafeCount(count: bigint): number {
    if (count > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_CATALOG_ENTRY);
    }
    return Number(count);
  }
}
