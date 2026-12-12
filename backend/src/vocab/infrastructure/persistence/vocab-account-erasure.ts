import type { Prisma } from '@prisma/client';

type TransactionClient = Prisma.TransactionClient;

// The account row is tombstoned rather than deleted, so its foreign-key cascades never fire.
// This removes what those cascades would: the account's decks (with their cards and everyone's
// progress on them) and the account's own activity on other decks. Forks of its public decks
// belong to their owners and survive; their source link is cleared by the deck relation.
export async function eraseVocabAccountData(tx: TransactionClient, userId: string): Promise<void> {
  await tx.vocabProgress.deleteMany({ where: { userId } });
  await tx.vocabStudyAttempt.deleteMany({ where: { userId } });
  await tx.vocabImportReceipt.deleteMany({ where: { userId } });
  await tx.deckEditorReceipt.deleteMany({ where: { userId } });
  await tx.matchSession.deleteMany({ where: { userId } });
  await tx.deckLeaderboard.deleteMany({ where: { userId } });
  await tx.deck.deleteMany({ where: { ownerUserId: userId } });
}
