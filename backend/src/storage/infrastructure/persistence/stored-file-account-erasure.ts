import type { Prisma } from '@prisma/client';

type TransactionClient = Prisma.TransactionClient;

// Queues the account's files for the pending-file cleanup, which removes the stored objects
// and then the rows. Attachments bound to an organization task stay: they belong to the task.
export async function queueAccountFilesForDeletion(
  tx: TransactionClient,
  userId: string,
  requestedAt: Date,
): Promise<void> {
  await tx.storedFile.updateMany({
    where: { ownerUserId: userId, taskId: null, deletionPendingAt: null },
    data: { deletionPendingAt: requestedAt },
  });
}
