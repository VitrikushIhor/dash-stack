import type { Prisma } from '@prisma/client';
import { ConflictException, UnauthorizedException } from '@common/exceptions/domain.exception';
import type { LearningOperationTicketClaims } from '../../application/ports/learning-operation-ticket.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { createLearningPrincipalKey } from '../security/learning-opening-identity';

export async function readLearningAuthoringReceipt(
  tx: Prisma.TransactionClient,
  claims: LearningOperationTicketClaims,
): Promise<unknown | null> {
  const receipt = await tx.learningReceipt.findUnique({
    where: {
      principalKey_operationName_operationId: {
        principalKey: createLearningPrincipalKey(claims.principalKind, claims.principalId),
        operationName: claims.operationName,
        operationId: claims.nonce,
      },
    },
    select: { payloadHash: true, expiresAt: true, outcome: true },
  });
  const now = Date.now();
  if (receipt !== null) {
    if (receipt.payloadHash !== claims.payloadHash)
      throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
    if (receipt.expiresAt.getTime() <= now)
      throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
    return receipt.outcome;
  }
  if (claims.admissionDeadline <= now)
    throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
  return null;
}

export async function writeLearningAuthoringReceipt(
  tx: Prisma.TransactionClient,
  claims: LearningOperationTicketClaims,
  outcome: Prisma.InputJsonObject,
): Promise<void> {
  const now = new Date();
  await tx.learningReceipt.create({
    data: {
      principalKey: createLearningPrincipalKey(claims.principalKind, claims.principalId),
      operationName: claims.operationName,
      operationId: claims.nonce,
      payloadHash: claims.payloadHash,
      outcome,
      createdAt: now,
      expiresAt: new Date(now.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
    },
  });
}
