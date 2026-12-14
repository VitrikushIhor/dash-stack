import { ConfigService } from '@nestjs/config';
import { LearningOperationTicketService } from '../../infrastructure/security/learning-operation-ticket.service';
import type { LearningAuthoringOperation } from '../../application/ports/authoring/learning-authoring-ticket.port';

export function createTestTicketService(): LearningOperationTicketService {
  return new LearningOperationTicketService(
    new ConfigService({
      learning: {
        operationSigningKeys: JSON.stringify({ v1: Buffer.alloc(32, 42).toString('base64') }),
        operationActiveKeyVersion: 'v1',
      },
    }),
  );
}

export function createAuthoringClaims(operation: LearningAuthoringOperation, actorUserId: string) {
  const tickets = createTestTicketService();
  return tickets.verifyAuthoringTicket(
    tickets.issueAuthoringTicket(operation, actorUserId).ticket,
    operation,
    actorUserId,
  );
}
