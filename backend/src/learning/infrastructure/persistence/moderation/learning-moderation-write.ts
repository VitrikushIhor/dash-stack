import { Prisma } from '@prisma/client';
import type { LearningPlatformAuditAction } from '../../../domain/platform/learning-platform-audit';

type Transaction = Prisma.TransactionClient;

export const MODERATION_WRITE_BATCH_SIZE = 500;

export function inBatches<T>(values: readonly T[]): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < values.length; start += MODERATION_WRITE_BATCH_SIZE) {
    batches.push(values.slice(start, start + MODERATION_WRITE_BATCH_SIZE));
  }
  return batches;
}

// Batches run one after another: an interactive transaction serves one statement at a time.
export async function writeInBatches<T>(
  values: readonly T[],
  write: (batch: T[]) => Promise<unknown>,
): Promise<void> {
  await inBatches(values).reduce<Promise<unknown>>(
    (previous, batch) => previous.then(() => write(batch)),
    Promise.resolve(),
  );
}

// Callers pass ids already ordered for locking.
export async function lockTopicsForUpdate(
  transaction: Transaction,
  topicIds: readonly string[],
): Promise<void> {
  for (const batch of inBatches(topicIds)) {
    await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "learning_topics"
      WHERE "id" IN (${Prisma.join(batch)})
      ORDER BY "id" ASC
      FOR UPDATE
    `;
  }
}

export async function lockLineageRootsForUpdate(
  transaction: Transaction,
  rootLineageIds: readonly string[],
): Promise<void> {
  for (const batch of inBatches(rootLineageIds)) {
    await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "learning_test_lineage"
      WHERE "id" IN (${Prisma.join(batch)})
      ORDER BY "id" ASC
      FOR UPDATE
    `;
  }
}

// Callers pass ids already ordered for locking.
export async function lockTestsForUpdate(
  transaction: Transaction,
  testIds: readonly string[],
): Promise<void> {
  for (const batch of inBatches(testIds)) {
    await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "learning_tests"
      WHERE "id" IN (${Prisma.join(batch)})
      ORDER BY "id" ASC
      FOR UPDATE
    `;
  }
}

const IDEMPOTENT_AUDIT_SELECT = {
  actorUserId: true,
  action: true,
  targetKind: true,
  targetId: true,
  reason: true,
  details: true,
} satisfies Prisma.PlatformAuditEventSelect;

export type IdempotentAuditEvent = Prisma.PlatformAuditEventGetPayload<{
  select: typeof IDEMPOTENT_AUDIT_SELECT;
}>;

export function findIdempotentAuditEvent(
  transaction: Transaction,
  action: LearningPlatformAuditAction,
  idempotencyKey: string,
): Promise<IdempotentAuditEvent | null> {
  return transaction.platformAuditEvent.findFirst({
    where: { action, details: { path: ['idempotencyKey'], equals: idempotencyKey } },
    select: IDEMPOTENT_AUDIT_SELECT,
  });
}

export function isSameAuditedOperation(
  event: IdempotentAuditEvent,
  expected: Pick<IdempotentAuditEvent, 'action' | 'actorUserId' | 'targetKind' | 'reason'>,
): boolean {
  return [
    event.action === expected.action,
    event.actorUserId === expected.actorUserId,
    event.targetKind === expected.targetKind,
    event.reason === expected.reason,
  ].every(Boolean);
}

export function isJsonObject(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: Prisma.JsonValue | undefined): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function isCountAtLeast(
  value: Prisma.JsonValue | undefined,
  minimum: number,
): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
}

export function parseRecordedDate(value: Prisma.JsonValue | undefined): Date | null {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function findInBatches<T>(
  ids: readonly string[],
  query: (batch: string[]) => Promise<T[]>,
): Promise<T[]> {
  const batches = await Promise.all(inBatches(ids).map(query));
  return batches.flat();
}
