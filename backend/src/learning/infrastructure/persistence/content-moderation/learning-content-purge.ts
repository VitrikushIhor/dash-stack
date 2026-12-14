import { Prisma } from '@prisma/client';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';

type Transaction = Prisma.TransactionClient;

// Removes every authored and learner row of the tests and keeps each test row as a
// tombstone, so lineage links and audit targets stay resolvable. Assets they used
// become unreferenced and are swept by the hourly media cleanup.
export async function purgeTestContent(
  tx: Transaction,
  testIds: readonly string[],
  purgedAt: Date,
): Promise<number> {
  if (testIds.length === 0) return 0;
  const ids = [...testIds];
  const versions = await tx.learningTestVersion.findMany({
    where: { testId: { in: ids } },
    select: { id: true },
  });
  const versionIds = versions.map(({ id }) => id);
  const attempts = await tx.learningAttempt.deleteMany({ where: { testId: { in: ids } } });
  await tx.learningOpening.deleteMany({ where: { testId: { in: ids } } });
  await tx.learningMediaUse.deleteMany({
    where: { OR: [{ testDraftId: { in: ids } }, { testVersionId: { in: versionIds } }] },
  });
  await tx.learningTopicVersionExercise.deleteMany({ where: { testId: { in: ids } } });
  await tx.learningTestVersionQuestion.deleteMany({ where: { versionId: { in: versionIds } } });
  await tx.learningTestVersionGroup.deleteMany({ where: { versionId: { in: versionIds } } });
  await tombstoneTests(tx, ids, purgedAt);
  await tx.learningTestVersion.deleteMany({ where: { id: { in: versionIds } } });
  await tx.learningTestDraftQuestion.deleteMany({ where: { testId: { in: ids } } });
  await tx.learningTestDraftGroup.deleteMany({ where: { testId: { in: ids } } });
  await tx.learningTestDraft.deleteMany({ where: { testId: { in: ids } } });
  return attempts.count;
}

// Embedded tests keep their null visibility; standalone ones must stay PRIVATE.
async function tombstoneTests(tx: Transaction, testIds: string[], purgedAt: Date): Promise<void> {
  await tx.$executeRaw`
    UPDATE "learning_tests"
    SET "current_version_id" = NULL,
        "published_at" = NULL,
        "visibility" = CASE WHEN "topic_id" IS NULL THEN ${LEARNING_TEST_VISIBILITY.PRIVATE} ELSE NULL END,
        "deleted_at" = COALESCE("deleted_at", ${purgedAt}::timestamptz),
        "access_revision" = "access_revision" + 1,
        "updated_at" = ${purgedAt}::timestamptz
    WHERE "id" IN (${Prisma.join(testIds)})
  `;
}

export async function purgeTopicContent(
  tx: Transaction,
  topicId: string,
  purgedAt: Date,
): Promise<void> {
  const versions = await tx.learningTopicVersion.findMany({
    where: { topicId },
    select: { id: true },
  });
  const versionIds = versions.map(({ id }) => id);
  await tx.learningTopicDraftExercise.deleteMany({ where: { topicId } });
  await tx.learningMediaUse.deleteMany({
    where: { OR: [{ topicDraftId: topicId }, { topicVersionId: { in: versionIds } }] },
  });
  await tx.learningTopicVersionExercise.deleteMany({
    where: { topicVersionId: { in: versionIds } },
  });
  await tx.$executeRaw`
    UPDATE "learning_topics"
    SET "current_version_id" = NULL,
        "published_at" = NULL,
        "visibility" = ${LEARNING_TEST_VISIBILITY.PRIVATE},
        "deleted_at" = COALESCE("deleted_at", ${purgedAt}::timestamptz),
        "access_revision" = "access_revision" + 1,
        "updated_at" = ${purgedAt}::timestamptz
    WHERE "id" = ${topicId}
  `;
  await tx.learningTopicVersion.deleteMany({ where: { topicId } });
  await tx.learningTopicDraft.deleteMany({ where: { topicId } });
}
