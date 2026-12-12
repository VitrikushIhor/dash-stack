import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { PrismaService } from 'nestjs-prisma';
import type { z } from 'zod';
import {
  ConflictException,
  InternalErrorException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import { LEARNING_OPERATION_PRINCIPAL_KIND } from '../../application/ports/learning-operation-ticket.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { createLearningPrincipalKey } from '../security/learning-opening-identity';
import { isPrismaUniqueConstraintViolation } from './prisma-unique-violation';

export type UserOperationReceiptKey = {
  readonly principalKey: string;
  readonly operationName: string;
  readonly operationId: string;
};

export type UserOperation<T> = {
  readonly key: UserOperationReceiptKey;
  readonly payloadHash: string;
  readonly outcomeSchema: z.ZodType<T>;
};

export function userOperation<T>(input: {
  readonly actorUserId: string;
  readonly operationName: string;
  readonly operationId: string;
  readonly payload: Record<string, unknown>;
  readonly outcomeSchema: z.ZodType<T>;
}): UserOperation<T> {
  return {
    key: {
      principalKey: createLearningPrincipalKey(
        LEARNING_OPERATION_PRINCIPAL_KIND.USER,
        input.actorUserId,
      ),
      operationName: input.operationName,
      operationId: input.operationId,
    },
    payloadHash: createHash('sha256').update(JSON.stringify(input.payload)).digest('hex'),
    outcomeSchema: input.outcomeSchema,
  };
}

export async function replayUserOperation<T>(
  client: Prisma.TransactionClient,
  operation: UserOperation<T>,
): Promise<T | null> {
  const receipt = await client.learningReceipt.findUnique({
    where: { principalKey_operationName_operationId: operation.key },
    select: { payloadHash: true, expiresAt: true, outcome: true },
  });
  if (receipt === null) return null;
  if (receipt.payloadHash !== operation.payloadHash) {
    throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
  }
  if (receipt.expiresAt.getTime() <= Date.now()) {
    throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
  }
  const parsed = operation.outcomeSchema.safeParse(receipt.outcome);
  if (!parsed.success) {
    throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
  }
  return parsed.data;
}

export async function recordUserOperation<T extends Prisma.InputJsonObject>(
  tx: Prisma.TransactionClient,
  operation: UserOperation<T>,
  outcome: T,
): Promise<T> {
  const createdAt = new Date();
  await tx.learningReceipt.create({
    data: {
      ...operation.key,
      payloadHash: operation.payloadHash,
      outcome,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
    },
  });
  return outcome;
}

// A concurrent request with the same operation id loses the receipt insert race with a
// unique violation; it then replays the winner's stored outcome.
export async function runIdempotentUserOperation<T>(
  prisma: PrismaService,
  operation: UserOperation<T>,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(work);
  } catch (error: unknown) {
    if (!isPrismaUniqueConstraintViolation(error)) throw error;
    const replayed = await replayUserOperation(prisma, operation);
    if (replayed === null) throw error;
    return replayed;
  }
}
