import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';

export const LEARNING_EXPIRED_VERSION_MEDIA_USE_BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;

@Injectable()
export class LearningExpiredVersionMediaUseCleanupService {
  private readonly logger = new Logger(LearningExpiredVersionMediaUseCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  async run(now: Date): Promise<number> {
    let deleted = 0;

    for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
      const count = await this.runExpiredVersionMediaUseBatch(
        now,
        LEARNING_EXPIRED_VERSION_MEDIA_USE_BATCH_SIZE,
      );
      deleted += count;
      if (count < LEARNING_EXPIRED_VERSION_MEDIA_USE_BATCH_SIZE) {
        if (await this.hasExpiredVersionMediaUseBacklog(now)) continue;
        this.logger.log(`Expired Learning version media uses removed: uses=${deleted}`);
        return deleted;
      }
    }

    if (await this.hasExpiredVersionMediaUseBacklog(now)) {
      throw new Error('Learning expired version media-use backlog remains after bounded run');
    }

    this.logger.log(`Expired Learning version media uses removed: uses=${deleted}`);
    return deleted;
  }

  async runExpiredVersionMediaUseBatch(now: Date, limit: number): Promise<number> {
    this.validateBatch(now, limit);

    return this.prisma.$executeRaw`
      WITH victims AS (
        SELECT media_use."id"
        FROM "learning_media_uses" AS media_use
        WHERE ${this.expiredVersionMediaUse(now)}
        ORDER BY media_use."id"
        LIMIT ${limit}
        FOR UPDATE OF media_use SKIP LOCKED
      )
      DELETE FROM "learning_media_uses" AS media_use
      USING victims
      WHERE media_use."id" = victims."id"
    `;
  }

  async hasExpiredVersionMediaUseBacklog(now: Date): Promise<boolean> {
    this.validateBatch(now, 1);
    const result = await this.prisma.$queryRaw<Array<{ backlog: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM "learning_media_uses" AS media_use
        WHERE ${this.expiredVersionMediaUse(now)}
      ) AS "backlog"
    `;
    if (!result[0]) throw new Error('Learning expired version media-use backlog query failed');
    return result[0].backlog;
  }

  // Published versions are immutable. Keep their media while current pointers, live bindings/results,
  // current topic pins or retained moderation evidence still grant access. A deleted descendant also
  // keeps its media while any ancestor test or its own topic is not deleted: either may be blocked later,
  // and that block would make the descendant reviewable again.
  private expiredVersionMediaUse(now: Date): Prisma.Sql {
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
                OR (
                  test."deleted_at" IS NOT NULL
                  AND NOT EXISTS (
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
                      AND (
                        moderation_case."state" = 'OPEN'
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
                      )
                  )
                  AND NOT EXISTS (
                    SELECT 1 FROM "learning_topics" AS owning_topic
                    WHERE owning_topic."id" = test."topic_id"
                      AND owning_topic."deleted_at" IS NULL
                  )
                  AND NOT EXISTS (
                    WITH RECURSIVE "test_lineage_ancestors" AS (
                      SELECT ancestor."id", ancestor."parent_id"
                      FROM "learning_test_lineage" AS ancestor
                      WHERE ancestor."id" = lineage."id"
                      UNION
                      SELECT parent."id", parent."parent_id"
                      FROM "learning_test_lineage" AS parent
                      INNER JOIN "test_lineage_ancestors" AS child
                        ON parent."id" = child."parent_id"
                    )
                    SELECT 1
                    FROM "test_lineage_ancestors" AS ancestor
                    INNER JOIN "learning_tests" AS possible_anchor
                      ON possible_anchor."lineage_id" = ancestor."id"
                    WHERE possible_anchor."deleted_at" IS NULL
                  )
                )
              )
              AND NOT EXISTS (
                SELECT 1 FROM "learning_test_openings" AS opening
                WHERE opening."test_version_id" = test_version."id"
                  AND opening."revoked_at" IS NULL
                  AND opening."expires_at" > ${now}
              )
              AND NOT EXISTS (
                SELECT 1 FROM "learning_test_attempts" AS attempt
                WHERE attempt."test_version_id" = test_version."id"
                  AND attempt."erased_at" IS NULL
                  AND attempt."expires_at" > ${now}
              )
              AND NOT EXISTS (
                SELECT 1 FROM "learning_topic_version_exercises" AS exercise
                INNER JOIN "learning_topic_versions" AS topic_version
                  ON topic_version."id" = exercise."topic_version_id"
                INNER JOIN "learning_topics" AS topic ON topic."id" = topic_version."topic_id"
                WHERE exercise."test_version_id" = test_version."id"
                  AND topic."current_version_id" = topic_version."id"
                  AND (
                    topic."deleted_at" IS NULL
                    OR EXISTS (
                      SELECT 1 FROM "learning_moderation_cases" AS moderation_case
                      WHERE moderation_case."topic_id" = topic."id"
                        AND (
                          moderation_case."state" = 'OPEN'
                          OR moderation_case."evidence_expires_at" > ${now}
                          OR EXISTS (
                            SELECT 1 FROM "learning_topic_restrictions" AS restriction
                            WHERE restriction."case_id" = moderation_case."id"
                              AND restriction."lifted_at" IS NULL
                          )
                        )
                    )
                  )
              )
              AND NOT EXISTS (
                SELECT 1 FROM "learning_moderation_evidence" AS evidence
                WHERE evidence."test_version_id" = test_version."id"
              )
          )
        ) OR (
          media_use."topic_version_id" IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM "learning_topic_versions" AS topic_version
            INNER JOIN "learning_topics" AS topic ON topic."id" = topic_version."topic_id"
            WHERE topic_version."id" = media_use."topic_version_id"
              AND (
                topic."current_version_id" IS DISTINCT FROM topic_version."id"
                OR (
                  topic."deleted_at" IS NOT NULL
                  AND NOT EXISTS (
                    SELECT 1 FROM "learning_moderation_cases" AS moderation_case
                    WHERE moderation_case."topic_id" = topic."id"
                      AND (
                        moderation_case."state" = 'OPEN'
                        OR moderation_case."evidence_expires_at" > ${now}
                        OR EXISTS (
                          SELECT 1 FROM "learning_topic_restrictions" AS restriction
                          WHERE restriction."case_id" = moderation_case."id"
                            AND restriction."lifted_at" IS NULL
                        )
                      )
                  )
                )
              )
              AND NOT EXISTS (
                SELECT 1 FROM "learning_moderation_evidence" AS evidence
                WHERE evidence."topic_version_id" = topic_version."id"
              )
          )
        )`;
  }

  private validateBatch(now: Date, limit: number): void {
    if (
      Number.isNaN(now.getTime()) ||
      now.getTime() > Date.now() ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > LEARNING_EXPIRED_VERSION_MEDIA_USE_BATCH_SIZE
    ) {
      throw new Error('Invalid Learning version media-use cleanup batch');
    }
  }
}
