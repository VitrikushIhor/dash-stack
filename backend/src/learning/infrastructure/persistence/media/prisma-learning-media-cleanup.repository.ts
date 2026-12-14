import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { ConflictException } from '@common/exceptions/domain.exception';
import type {
  ClaimedLearningMediaForDeletion,
  LearningMediaCleanupRepositoryPort,
} from '../../../application/ports/media/learning-media-cleanup.repository.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { MS_PER_HOUR } from '../../../domain/time-units';
import {
  LEARNING_MEDIA_LIMITS,
  LEARNING_MEDIA_STATE,
} from '../../../domain/topics/learning-media.types';

const CLAIM_LEASE_MS = LEARNING_MEDIA_LIMITS.CLEANUP_CLAIM_LEASE_HOURS * MS_PER_HOUR;
// At most this share of a batch retries stale DELETING claims, so fresh work keeps moving.
const STALE_CLAIM_BATCH_DIVISOR = 5;
const { UPLOADING, READY, DELETING } = LEARNING_MEDIA_STATE;

@Injectable()
export class PrismaLearningMediaCleanupRepository implements LearningMediaCleanupRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  claimExpiredUnreferenced(
    expiredBefore: Date,
    claimedAt: Date,
    limit: number,
  ): Promise<readonly ClaimedLearningMediaForDeletion[]> {
    const staleClaimBefore = new Date(claimedAt.getTime() - CLAIM_LEASE_MS);
    const retryLimit = Math.min(limit, Math.max(1, Math.floor(limit / STALE_CLAIM_BATCH_DIVISOR)));
    return this.prisma.$transaction(
      async (tx) => {
        const candidates = await tx.$queryRaw<Array<{ readonly id: string }>>`
        WITH fresh_candidates AS (
          SELECT asset."id", asset."lease_expires_at"
          FROM "learning_media_assets" AS asset
          WHERE asset."state" IN (${UPLOADING}, ${READY})
            AND asset."lease_expires_at" <= ${expiredBefore}
            AND asset."deletion_claimed_at" IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM "learning_media_uses" AS media_use
            WHERE media_use."asset_id" = asset."id"
          )
          ORDER BY asset."lease_expires_at", asset."id"
          LIMIT ${limit}
          FOR UPDATE OF asset SKIP LOCKED
        ), retry_candidates AS (
          SELECT asset."id"
          FROM "learning_media_assets" AS asset
          WHERE asset."state" = ${DELETING}
            AND asset."deletion_claimed_at" <= ${staleClaimBefore}
            AND NOT EXISTS (
              SELECT 1 FROM "learning_media_uses" AS media_use
              WHERE media_use."asset_id" = asset."id"
            )
          ORDER BY asset."deletion_claimed_at", asset."id"
          LIMIT ${retryLimit}
          FOR UPDATE OF asset SKIP LOCKED
        ), selected_fresh AS (
          SELECT fresh."id"
          FROM fresh_candidates AS fresh
          ORDER BY fresh."lease_expires_at", fresh."id"
          LIMIT ${limit} - (SELECT COUNT(*)::int FROM retry_candidates)
        ), candidates AS (
          SELECT "id" FROM selected_fresh
          UNION ALL
          SELECT "id" FROM retry_candidates
        )
        SELECT asset."id"
        FROM "learning_media_assets" AS asset
        INNER JOIN candidates ON candidates."id" = asset."id"
        ORDER BY asset."lease_expires_at", asset."id"
        FOR UPDATE OF asset SKIP LOCKED
      `;

        if (candidates.length === 0) return [];

        return tx.$queryRaw<ClaimedLearningMediaForDeletion[]>`
        UPDATE "learning_media_assets" AS asset
        SET "state" = ${DELETING},
            "deletion_claimed_at" = ${claimedAt}
        WHERE asset."id" IN (${Prisma.join(candidates.map(({ id }) => id))})
          AND (
            (asset."state" IN (${UPLOADING}, ${READY}) AND asset."lease_expires_at" <= ${expiredBefore}
              AND asset."deletion_claimed_at" IS NULL)
            OR (asset."state" = ${DELETING} AND asset."deletion_claimed_at" <= ${staleClaimBefore})
          )
          AND NOT EXISTS (
            SELECT 1 FROM "learning_media_uses" AS media_use
            WHERE media_use."asset_id" = asset."id"
          )
        RETURNING asset."id", asset."storage_key" AS "storageKey"
      `;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async deleteClaimed(assetId: string, claimedAt: Date): Promise<void> {
    const deleted = await this.prisma.learningAsset.deleteMany({
      where: {
        id: assetId,
        state: DELETING,
        deletionClaimedAt: claimedAt,
        uses: { none: {} },
      },
    });
    if (deleted.count !== 1) {
      throw new ConflictException(LEARNING_ERRORS.MEDIA_CLEANUP_CLAIM_LOST);
    }
  }
}
