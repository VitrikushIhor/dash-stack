import type { Prisma } from '@prisma/client';
import { NotFoundException } from '@common/exceptions/domain.exception';
import { lockActiveUser } from '@common/persistence/lock-active-user';
import {
  LEARNING_OPERATION_PRINCIPAL_KIND,
  type LearningOperationTicketClaims,
} from '../../application/ports/learning-operation-ticket.port';

type PrincipalClaims = Pick<LearningOperationTicketClaims, 'principalKind' | 'principalId'>;

// Locks a user principal's account before any Learning lock, matching account deletion's order.
export async function ensureActiveLearningPrincipal(
  tx: Prisma.TransactionClient,
  claims: PrincipalClaims,
  notFoundMessage: string,
): Promise<void> {
  if (claims.principalKind !== LEARNING_OPERATION_PRINCIPAL_KIND.USER) return;
  if (!(await lockActiveUser(tx, claims.principalId))) {
    throw new NotFoundException(notFoundMessage);
  }
}
