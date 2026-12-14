import type { Prisma } from '@prisma/client';
import { collectLearningLineageSubtree } from '../../../domain/moderation/collect-learning-lineage-subtree';

export async function readLineageSubtree(
  transaction: Prisma.TransactionClient,
  rootLineageId: string,
  anchorLineageId: string,
): Promise<string[]> {
  const treeLineages = await transaction.learningLineage.findMany({
    where: { rootId: rootLineageId },
    orderBy: { id: 'asc' },
    select: { id: true, parentId: true },
  });
  return collectLearningLineageSubtree(treeLineages, anchorLineageId);
}
