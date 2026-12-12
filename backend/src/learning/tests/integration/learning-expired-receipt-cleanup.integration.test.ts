import { randomUUID } from 'node:crypto';
import { PrismaService } from 'nestjs-prisma';
import {
  createIsolatedPostgres,
  type IsolatedPostgres,
} from '../../../common/testing/isolated-postgres';
import { requireLearningTestDatabaseUrl } from '../../../common/testing/learning-test-database';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { LearningExpiredReceiptCleanupService } from '../../infrastructure/maintenance/learning-expired-receipt-cleanup.service';

const databaseUrl = requireLearningTestDatabaseUrl('Expired receipt cleanup');

describe('Learning expired receipt cleanup PostgreSQL', () => {
  let database: IsolatedPostgres;
  let prisma: PrismaService;
  let cleanup: LearningExpiredReceiptCleanupService;
  let receiptIds: string[];

  beforeAll(async () => {
    database = await createIsolatedPostgres(databaseUrl);
    prisma = database.prisma;
    cleanup = new LearningExpiredReceiptCleanupService(prisma);
  }, 60_000);

  afterAll(async () => database?.close());

  beforeEach(() => {
    receiptIds = [];
  });

  afterEach(async () => {
    await prisma.learningReceipt.deleteMany({ where: { id: { in: receiptIds } } });
  });

  it('should_remove_expired_receipts_in_bounded_idempotent_batches', async () => {
    const now = new Date(Date.now() - 1_000);
    const expiredIds = [randomUUID(), randomUUID()];
    const activeId = randomUUID();
    receiptIds = [...expiredIds, activeId];
    await prisma.learningReceipt.createMany({
      data: [
        ...expiredIds.map((id) => ({
          id,
          principalKey: `guest:${id}`,
          operationName: 'OPEN_TEST',
          operationId: id,
          payloadHash: id,
          outcome: { attemptId: id },
          createdAt: new Date(now.getTime() - LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
          expiresAt: now,
        })),
        {
          id: activeId,
          principalKey: `guest:${activeId}`,
          operationName: 'OPEN_TEST',
          operationId: activeId,
          payloadHash: activeId,
          outcome: { attemptId: activeId },
          createdAt: new Date(now.getTime() + 1 - LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
          expiresAt: new Date(now.getTime() + 1),
        },
      ],
    });

    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(true);
    await expect(cleanup.deleteExpiredBatch(now, 1)).resolves.toBe(1);
    expect(await prisma.learningReceipt.count({ where: { id: { in: expiredIds } } })).toBe(1);
    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(true);

    await expect(cleanup.deleteExpiredBatch(now, 1)).resolves.toBe(1);
    await expect(cleanup.hasExpiredBacklog(now)).resolves.toBe(false);
    await expect(cleanup.deleteExpiredBatch(now, 1)).resolves.toBe(0);
    expect(await prisma.learningReceipt.findUnique({ where: { id: activeId } })).not.toBeNull();
  });
});
