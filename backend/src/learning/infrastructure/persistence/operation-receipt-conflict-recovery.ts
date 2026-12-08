import { Prisma, type Prisma as PrismaTypes } from '@prisma/client';
import { ConflictException, UnauthorizedException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

export interface OperationReceiptRecord {
  payloadHash: string;
  expiresAt: Date;
  outcome: PrismaTypes.JsonValue;
}

interface RecoveryOptions<TResult> {
  payloadHash: string;
  readReceipt: () => Promise<OperationReceiptRecord | null>;
  parseOutcome: (outcome: PrismaTypes.JsonValue) => TResult;
}

export async function recoverOperationReceiptConflict<TResult>(
  error: unknown,
  options: RecoveryOptions<TResult>,
): Promise<TResult> {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    throw error;
  }
  const receipt = await options.readReceipt();
  if (receipt === null) throw error;
  if (receipt.payloadHash !== options.payloadHash) {
    throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
  }
  if (receipt.expiresAt.getTime() <= Date.now()) {
    throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
  }
  return options.parseOutcome(receipt.outcome);
}
