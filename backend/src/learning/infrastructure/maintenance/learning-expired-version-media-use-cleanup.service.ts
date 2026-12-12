import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { LEARNING_MODERATION_CASE_STATE } from '../../domain/moderation/learning-moderation';
import {
  assertValidCleanupBatch,
  assertValidCleanupCutoff,
  type LearningCleanupBacklogRow,
  type LearningCleanupTarget,
  readCleanupBacklog,
  runBoundedLearningCleanup,
} from './bounded-learning-cleanup';

// A case keeps related content reviewable while it is open, inside its evidence window,
// or while any restriction it created is still active.
function moderationCaseRetainsContent(now: Date): Prisma.Sql {
  return Prisma.sql`(
    moderation_case."state" = ${LEARNING_MODERATION_CASE_STATE.OPEN}
    OR moderation_case."evidence_expires_at" > ${now}
    OR EXISTS (
      SELECT 1 FROM "learning_test_restrictions" AS active_restriction
      WHERE active_restriction."case_id" = moderation_case."id"
        AND active_restriction."lifted_at" IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM "learning_topic_restrictions" AS active_restriction
      WHERE active_restriction."case_id" = moderation_case."id"
        AND active_restriction."lifted_at" IS NULL
    )
  )`;
}

function topicRetainedByModeration(now: Date): Prisma.Sql {
  return Prisma.sql`EXISTS (
    SELECT 1 FROM "learning_moderation_cases" AS moderation_case
    WHERE moderation_case."topic_id" = topic."id"
      AND ${moderationCaseRetainsContent(now)}
  )`;
}

// A deleted test keeps its media while a case still covers its lineage or topic, while its
// topic is live, or while any test along its ancestor lineage is live: that ancestor may be
// blocked later, which makes the deleted descendant reviewable again.
function deletedTestStillAnchored(now: Date): Prisma.Sql {
  return Prisma.sql`(
    EXISTS (
      SELECT 1 FROM "learning_moderation_cases" AS moderation_case
      WHERE (
        moderation_case."root_lineage_id" IN (lineage."root_id", lineage."id")
        OR moderation_case."topic_id" = test."topic_id"
        OR EXISTS (
          SELECT 1 FROM "learning_test_restrictions" AS restriction
          WHERE restriction."case_id" = moderation_case."id"
            AND restriction."lineage_id" = test."lineage_id"
        )
      )
        AND ${moderationCaseRetainsContent(now)}
    )
    OR EXISTS (
      SELECT 1 FROM "learning_topics" AS owning_topic
      WHERE owning_topic."id" = test."topic_id"
        AND owning_topic."deleted_at" IS NULL
    )
    OR EXISTS (
      WITH RECURSIVE "test_lineage_ancestors" AS (
        SELECT ancestor."id", ancestor."parent_id"
        FROM "learning_test_lineage" AS ancestor
        WHERE ancestor."id" = lineage."id"
        UNION
        SELECT parent."id", parent."parent_id"
        FROM "learning_test_lineage" AS parent
        INNER JOIN "test_lineage_ancestors" AS child ON parent."id" = child."parent_id"
      )
      SELECT 1
      FROM "test_lineage_ancestors" AS ancestor
      INNER JOIN "learning_tests" AS possible_anchor
        ON possible_anchor."lineage_id" = ancestor."id"
      WHERE possible_anchor."deleted_at" IS NULL
    )
  )`;
}

function testVersionStillReachable(now: Date): Prisma.Sql {
  return Prisma.sql`(
    EXISTS (
      SELECT 1 FROM "learning_test_openings" AS opening
      WHERE opening."test_version_id" = test_version."id"
        AND opening."revoked_at" IS NULL
        AND opening."expires_at" > ${now}
    )
    OR EXISTS (
      SELECT 1 FROM "learning_test_attempts" AS attempt
      WHERE attempt."test_version_id" = test_version."id"
        AND attempt."erased_at" IS NULL
        AND attempt."expires_at" > ${now}
    )
    OR EXISTS (
      SELECT 1 FROM "learning_topic_version_exercises" AS exercise
      INNER JOIN "learning_topic_versions" AS topic_version
        ON topic_version."id" = exercise."topic_version_id"
      INNER JOIN "learning_topics" AS topic ON topic."id" = topic_version."topic_id"
      WHERE exercise."test_version_id" = test_version."id"
        AND topic."current_version_id" = topic_version."id"
        AND (topic."deleted_at" IS NULL OR ${topicRetainedByModeration(now)})
    )
    OR EXISTS (
      SELECT 1 FROM "learning_moderation_evidence" AS evidence
      WHERE evidence."test_version_id" = test_version."id"
    )
  )`;
}

function expiredTestVersionUse(now: Date): Prisma.Sql {
  return Prisma.sql`(
    media_use."test_version_id" IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM "learning_test_versions" AS test_version
      INNER JOIN "learning_tests" AS test ON test."id" = test_version."test_id"
      INNER JOIN "learning_test_lineage" AS lineage ON lineage."id" = test."lineage_id"
      WHERE test_version."id" = media_use."test_version_id"
        AND (
          test."current_version_id" IS DISTINCT FROM test_version."id"
          OR (test."deleted_at" IS NOT NULL AND NOT ${deletedTestStillAnchored(now)})
        )
        AND NOT ${testVersionStillReachable(now)}
    )
  )`;
}

function expiredTopicVersionUse(now: Date): Prisma.Sql {
  return Prisma.sql`(
    media_use."topic_version_id" IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM "learning_topic_versions" AS topic_version
      INNER JOIN "learning_topics" AS topic ON topic."id" = topic_version."topic_id"
      WHERE topic_version."id" = media_use."topic_version_id"
        AND (
          topic."current_version_id" IS DISTINCT FROM topic_version."id"
          OR (topic."deleted_at" IS NOT NULL AND NOT ${topicRetainedByModeration(now)})
        )
        AND NOT EXISTS (
          SELECT 1 FROM "learning_moderation_evidence" AS evidence
          WHERE evidence."topic_version_id" = topic_version."id"
        )
    )
  )`;
}

// Published versions are immutable, so their media uses go only once no current pointer,
// live opening, attempt, topic pin or moderation evidence can still reach them.
function expiredVersionMediaUse(now: Date): Prisma.Sql {
  return Prisma.sql`
    FROM "learning_media_uses" AS media_use
    WHERE ${expiredTestVersionUse(now)} OR ${expiredTopicVersionUse(now)}
  `;
}

@Injectable()
export class LearningExpiredVersionMediaUseCleanupService implements LearningCleanupTarget {
  private readonly logger = new Logger(LearningExpiredVersionMediaUseCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  run(now: Date): Promise<number> {
    return runBoundedLearningCleanup(this, now);
  }

  async deleteExpiredBatch(now: Date, limit: number): Promise<number> {
    assertValidCleanupBatch(now, limit);

    const deleted = await this.prisma.$executeRaw`
      WITH victims AS (
        SELECT media_use."id"
        ${expiredVersionMediaUse(now)}
        ORDER BY media_use."id"
        LIMIT ${limit}
        FOR UPDATE OF media_use SKIP LOCKED
      )
      DELETE FROM "learning_media_uses" AS media_use
      USING victims
      WHERE media_use."id" = victims."id"
    `;

    if (deleted > 0) {
      this.logger.log(`Expired Learning version media uses removed: uses=${deleted}`);
    }
    return deleted;
  }

  async hasExpiredBacklog(now: Date): Promise<boolean> {
    assertValidCleanupCutoff(now);

    const rows = await this.prisma.$queryRaw<LearningCleanupBacklogRow[]>`
      SELECT EXISTS (
        SELECT 1
        ${expiredVersionMediaUse(now)}
      ) AS "backlog"
    `;
    return readCleanupBacklog(rows);
  }
}
