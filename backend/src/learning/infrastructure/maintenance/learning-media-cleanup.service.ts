import { Inject, Injectable, Logger } from '@nestjs/common';
import type { LearningMediaStoragePort } from '../../application/ports/learning-media-storage.port';
import type { LearningMediaCleanupRepositoryPort } from '../../application/ports/learning-media-cleanup.repository.port';

const MAX_CLEANUP_BATCH_SIZE = 100;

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
    @Inject('LearningMediaCleanupRepositoryPort')
    private readonly repository: LearningMediaCleanupRepositoryPort,
    @Inject('LearningMediaStoragePort')
    private readonly storage: LearningMediaStoragePort,
  ) {}

  async run(before: Date, limit: number): Promise<LearningMediaCleanupResult> {
    this.validateBatch(before, limit);
    const claimedAt = new Date();
    const assets = await this.repository.claimExpiredUnreferenced(before, claimedAt, limit);
    const failures: unknown[] = [];
    let deleted = 0;

    for (const asset of assets) {
      try {
        await this.storage.delete(asset.storageKey);
        await this.repository.deleteClaimed(asset.id, claimedAt);
        deleted += 1;
      } catch (error: unknown) {
        failures.push(error);
        this.logger.error(`Failed to remove expired Learning media asset ${asset.id}`);
      }
    }

    if (failures.length > 0) {
      throw new LearningMediaCleanupFailure(assets.length, deleted, failures.length, failures);
    }

    this.logger.log(
      `Expired Learning media cleanup: attempted=${assets.length} deleted=${deleted}`,
    );
    return { attempted: assets.length, deleted };
  }

  private validateBatch(before: Date, limit: number): void {
    if (
      Number.isNaN(before.getTime()) ||
      before.getTime() > Date.now() ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > MAX_CLEANUP_BATCH_SIZE
    ) {
      throw new Error('Invalid Learning media cleanup batch');
    }
  }
}
