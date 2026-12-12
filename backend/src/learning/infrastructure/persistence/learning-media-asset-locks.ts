import { Prisma } from '@prisma/client';
import { BadRequestException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_MEDIA_STATE } from '../../domain/topics/learning-media.types';

type TransactionClient = Prisma.TransactionClient;

// Locks the given assets in id order, so concurrent writers cannot interleave and
// media cleanup claims cannot race the READY check and media-use replacement.
export async function lockAssets(
  tx: TransactionClient,
  assetIds: readonly string[],
): Promise<void> {
  if (assetIds.length === 0) return;
  await tx.$queryRaw`
    SELECT "id"
    FROM "learning_media_assets"
    WHERE "id" IN (${Prisma.join([...assetIds])})
    ORDER BY "id"
    FOR UPDATE
  `;
}

export async function assertOwnedReadyAssets(
  tx: TransactionClient,
  assetIds: readonly string[],
  actorUserId: string,
): Promise<void> {
  if (assetIds.length === 0) return;
  const ownedReadyAssets = await tx.learningAsset.findMany({
    where: {
      id: { in: [...assetIds] },
      uploaderUserId: actorUserId,
      state: LEARNING_MEDIA_STATE.READY,
      deletionClaimedAt: null,
    },
    select: { id: true },
  });
  if (ownedReadyAssets.length !== assetIds.length) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_LEARNING_MEDIA);
  }
}
