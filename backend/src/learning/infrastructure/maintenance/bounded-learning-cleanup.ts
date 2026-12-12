import { BadRequestException, InternalErrorException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

export const LEARNING_CLEANUP_LIMITS = {
  BATCH_SIZE: 100,
  MAX_BATCHES_PER_RUN: 10,
} as const;

export type LearningCleanupTarget = {
  deleteExpiredBatch(now: Date, limit: number): Promise<number>;
  hasExpiredBacklog(now: Date): Promise<boolean>;
};

export type LearningCleanupBacklogRow = { readonly backlog: boolean };

export function assertValidCleanupCutoff(now: Date): void {
  if (Number.isNaN(now.getTime()) || now.getTime() > Date.now()) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_CLEANUP_BATCH);
  }
}

export function assertValidCleanupBatch(now: Date, limit: number): void {
  assertValidCleanupCutoff(now);
  const positiveInteger = Number.isInteger(limit) && limit >= 1;
  if (!positiveInteger || limit > LEARNING_CLEANUP_LIMITS.BATCH_SIZE) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_CLEANUP_BATCH);
  }
}

export function readCleanupBacklog(rows: readonly LearningCleanupBacklogRow[]): boolean {
  const [row] = rows;
  if (row === undefined) {
    throw new InternalErrorException(LEARNING_ERRORS.CLEANUP_BACKLOG_UNAVAILABLE);
  }
  return row.backlog;
}

// A short batch can still leave rows behind when SKIP LOCKED passed over rows a
// live request holds, so the backlog is probed before the run stops early.
export async function runBoundedLearningCleanup(
  target: LearningCleanupTarget,
  now: Date,
): Promise<number> {
  assertValidCleanupCutoff(now);

  let deletedTotal = 0;
  for (let index = 0; index < LEARNING_CLEANUP_LIMITS.MAX_BATCHES_PER_RUN; index += 1) {
    const deleted = await target.deleteExpiredBatch(now, LEARNING_CLEANUP_LIMITS.BATCH_SIZE);
    deletedTotal += deleted;
    const shortBatch = deleted < LEARNING_CLEANUP_LIMITS.BATCH_SIZE;
    if (shortBatch && !(await target.hasExpiredBacklog(now))) return deletedTotal;
  }

  if (await target.hasExpiredBacklog(now)) {
    throw new InternalErrorException(LEARNING_ERRORS.CLEANUP_BACKLOG_EXCEEDED);
  }
  return deletedTotal;
}
