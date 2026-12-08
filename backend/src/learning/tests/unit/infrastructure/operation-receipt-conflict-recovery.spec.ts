import { Prisma } from '@prisma/client';
import { ConflictException, UnauthorizedException } from '@common/exceptions/domain.exception';
import { recoverOperationReceiptConflict } from '../../../infrastructure/persistence/operation-receipt-conflict-recovery';

const receiptKey = {
  principalKey: 'user:actor-1',
  operationName: 'COPY_TOPIC_EXERCISE_TO_TOPIC',
  operationId: 'operation-1',
};

function uniqueConstraintError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

describe('Operation receipt conflict recovery', () => {
  it('should_replay_the_matching_receipt_outcome_after_a_unique_conflict', async () => {
    const error = uniqueConstraintError();
    const readReceipt = jest.fn().mockResolvedValue({
      payloadHash: 'payload-hash',
      expiresAt: new Date(Date.now() + 60_000),
      outcome: { value: 'stored' },
    });

    await expect(
      recoverOperationReceiptConflict(error, {
        payloadHash: 'payload-hash',
        readReceipt,
        parseOutcome: (outcome) => outcome,
      }),
    ).resolves.toEqual({ value: 'stored' });
  });

  it('should_rethrow_a_non_unique_constraint_error', async () => {
    const error = new Error('database unavailable');

    await expect(
      recoverOperationReceiptConflict(error, {
        payloadHash: 'payload-hash',
        readReceipt: jest.fn(),
        parseOutcome: (outcome) => outcome,
      }),
    ).rejects.toBe(error);
  });

  it('should_rethrow_a_unique_conflict_when_no_receipt_was_created', async () => {
    const error = uniqueConstraintError();

    await expect(
      recoverOperationReceiptConflict(error, {
        payloadHash: 'payload-hash',
        readReceipt: jest.fn().mockResolvedValue(null),
        parseOutcome: (outcome) => outcome,
      }),
    ).rejects.toBe(error);
  });

  it('should_reject_replay_when_the_operation_payload_changed', async () => {
    await expect(
      recoverOperationReceiptConflict(uniqueConstraintError(), {
        payloadHash: 'new-payload-hash',
        readReceipt: jest.fn().mockResolvedValue({
          payloadHash: 'stored-payload-hash',
          expiresAt: new Date(Date.now() + 60_000),
          outcome: { value: 'stored' },
        }),
        parseOutcome: (outcome) => outcome,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('should_reject_replay_when_the_receipt_is_expired', async () => {
    await expect(
      recoverOperationReceiptConflict(uniqueConstraintError(), {
        payloadHash: 'payload-hash',
        readReceipt: jest.fn().mockResolvedValue({
          payloadHash: 'payload-hash',
          expiresAt: new Date(Date.now() - 1),
          outcome: { value: 'stored' },
        }),
        parseOutcome: (outcome) => outcome,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
