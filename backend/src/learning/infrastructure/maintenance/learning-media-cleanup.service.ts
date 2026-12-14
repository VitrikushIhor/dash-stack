import { inspect } from 'node:util';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_MEDIA_LIMITS } from '../../domain/topics/learning-media.types';
import { LEARNING_MEDIA_TOKENS } from '../../application/ports/media/learning-media-tokens';
import type { LearningMediaStoragePort } from '../../application/ports/media/learning-media-storage.port';
import type {
  ClaimedLearningMediaForDeletion,
  LearningMediaCleanupRepositoryPort,
} from '../../application/ports/media/learning-media-cleanup.repository.port';

function isPastCutoff(before: Date): boolean {
  const cutoff = before.getTime();
  return !Number.isNaN(cutoff) && cutoff <= Date.now();
}

function isValidBatchSize(limit: number): boolean {
  const positiveInteger = Number.isInteger(limit) && limit >= 1;
  return positiveInteger && limit <= LEARNING_MEDIA_LIMITS.MAX_CLEANUP_BATCH_SIZE;
}

export class LearningMediaCleanupFailure extends Error {
  constructor(
    readonly attempted: number,
    readonly deleted: number,
    readonly failed: number,
    readonly failures: readonly unknown[],
  ) {
    super(`Learning media cleanup failed for ${failed} of ${attempted} claimed assets`);
    this.name = 'LearningMediaCleanupFailure';
  }
}

export type LearningMediaCleanupResult = {
  readonly attempted: number;
  readonly deleted: number;
};

@Injectable()
export class LearningMediaCleanupService {
  private readonly logger = new Logger(LearningMediaCleanupService.name);

  constructor(
    @Inject(LEARNING_MEDIA_TOKENS.CLEANUP_REPOSITORY)
    private readonly repository: LearningMediaCleanupRepositoryPort,
    @Inject(LEARNING_MEDIA_TOKENS.STORAGE)
    private readonly storage: LearningMediaStoragePort,
  ) {}

  async run(before: Date, limit: number): Promise<LearningMediaCleanupResult> {
    this.validateBatch(before, limit);
    const claimedAt = new Date();
    const assets = await this.repository.claimExpiredUnreferenced(before, claimedAt, limit);
    const outcomes = await Promise.allSettled(
      assets.map((asset) => this.removeAsset(asset, claimedAt)),
    );
    const failures = outcomes
      .filter((outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected')
      .map((outcome) => outcome.reason as unknown);
    const deleted = assets.length - failures.length;

    if (failures.length > 0) {
      throw new LearningMediaCleanupFailure(assets.length, deleted, failures.length, failures);
    }

    this.logger.log(
      `Expired Learning media cleanup: attempted=${assets.length} deleted=${deleted}`,
    );
    return { attempted: assets.length, deleted };
  }

  private async removeAsset(
    asset: ClaimedLearningMediaForDeletion,
    claimedAt: Date,
  ): Promise<void> {
    try {
      await this.storage.delete(asset.storageKey);
      await this.repository.deleteClaimed(asset.id, claimedAt);
    } catch (error: unknown) {
      this.logger.error(
        `Failed to remove expired Learning media asset ${asset.id}`,
        inspect(error),
      );
      throw error;
    }
  }

  private validateBatch(before: Date, limit: number): void {
    if (!isPastCutoff(before) || !isValidBatchSize(limit)) {
      throw new BadRequestException(LEARNING_ERRORS.INVALID_MEDIA_CLEANUP_BATCH);
    }
  }
}
