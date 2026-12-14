import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { InternalErrorException } from '@common/exceptions/domain.exception';
import { PrismaService } from 'nestjs-prisma';
import type {
  LearningOwnedTestLibraryPage,
  LearningOwnedTestLibraryReaderPort,
  LearningOwnedTestLibrarySearch,
} from '../../../application/ports/catalog/learning-owned-test-library.reader.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../../domain/enums/learning-english-level';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import { LEARNING_TEST_LIBRARY_LIMITS } from '../../../domain/tests/learning-test-library';

const libraryRowSchema = z
  .object({
    test_id: z.string().nullable(),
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
const visibilitySchema = z.enum(LEARNING_TEST_VISIBILITY).nullable();

type LibraryRow = z.infer<typeof libraryRowSchema>;

type LibraryPageRow = LibraryRow & {
  readonly test_id: string;
  readonly title: string;
  readonly description: string;
  readonly updated_at: Date;
  readonly page_open_count: bigint;
};

// The totals row joins an empty page as nulls, so only complete rows are tests.
function isLibraryRow(row: LibraryRow): row is LibraryPageRow {
  return [row.test_id, row.title, row.description, row.updated_at, row.page_open_count].every(
    (value) => value !== null,
  );
}

function toSafeCount(value: bigint): number {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_LIBRARY_ENTRY);
  }
  return Number(value);
}

@Injectable()
export class PrismaLearningOwnedTestLibraryReader implements LearningOwnedTestLibraryReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async searchOwnedTests(
    input: LearningOwnedTestLibrarySearch,
  ): Promise<LearningOwnedTestLibraryPage> {
    const offset = (input.page - LEARNING_TEST_LIBRARY_LIMITS.FIRST_PAGE) * input.pageSize;
    const rawRows: unknown = await this.prisma.$queryRaw`
      WITH eligible_tests AS MATERIALIZED (
        SELECT
          test."id" AS test_id,
          CASE WHEN draft."test_id" IS NULL THEN COALESCE(version."title", '') ELSE draft."title" END AS title,
          CASE WHEN draft."test_id" IS NULL THEN COALESCE(version."description", '') ELSE draft."description" END AS description,
          CASE WHEN draft."test_id" IS NULL THEN version."english_level" ELSE draft."english_level" END AS english_level,
          test."visibility",
          test."published_at",
          GREATEST(test."updated_at", COALESCE(draft."updated_at", test."updated_at")) AS updated_at,
          test."page_open_count"
        FROM "learning_tests" AS test
        LEFT JOIN "learning_test_drafts" AS draft
          ON draft."test_id" = test."id"
        LEFT JOIN "learning_test_versions" AS version
          ON version."id" = test."current_version_id"
          AND version."test_id" = test."id"
        WHERE test."owner_user_id" = ${input.actorUserId}
          AND test."deleted_at" IS NULL
          AND test."topic_id" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "learning_test_restrictions" AS restriction
            WHERE restriction."lineage_id" = test."lineage_id"
              AND restriction."lifted_at" IS NULL
          )
      ), totals AS (
        SELECT COUNT(*) AS total_count FROM eligible_tests
      )
      SELECT
        page."test_id",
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
          SELECT test.*, ROW_NUMBER() OVER (
            ORDER BY test."updated_at" DESC, test."test_id" ASC
          ) AS ordinal
          FROM eligible_tests AS test
        ) AS ranked
        ORDER BY ranked.ordinal
        LIMIT ${input.pageSize}
        OFFSET ${offset}
      ) AS page ON TRUE
      ORDER BY page.ordinal NULLS LAST
    `;
    const parsed = libraryRowsSchema.safeParse(rawRows);
    if (!parsed.success) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_LIBRARY_ENTRY);
    }

    const totalCount = toSafeCount(parsed.data[0]?.total_count ?? 0n);
    const items = parsed.data.filter(isLibraryRow).map((row) => {
      const englishLevel = englishLevelSchema.safeParse(row.english_level);
      const visibility = visibilitySchema.safeParse(row.visibility);
      if (!englishLevel.success || !visibility.success) {
        throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_LIBRARY_ENTRY);
      }
      return {
        testId: row.test_id,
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
