import type { Prisma } from '@prisma/client';
import { LEARNING_TOPIC_LIMITS } from '../../domain/topics/learning-topic-limits';

export function topicDraftMembership(
  topicId: string,
  testId: string,
): Prisma.LearningTopicDraftExerciseWhereUniqueInput {
  return { topicId_testId: { topicId, testId } };
}

// Positions are unique per topic, so the remaining exercises are first moved past
// every possible position and then renumbered from zero.
export async function removeTopicDraftMembership(
  tx: Prisma.TransactionClient,
  topicId: string,
  testId: string,
): Promise<void> {
  await tx.learningTopicDraftExercise.delete({ where: topicDraftMembership(topicId, testId) });
  const remaining = await tx.learningTopicDraftExercise.findMany({
    where: { topicId },
    orderBy: [{ position: 'asc' }, { testId: 'asc' }],
    select: { testId: true },
  });
  await tx.learningTopicDraftExercise.updateMany({
    where: { topicId },
    data: { position: { increment: LEARNING_TOPIC_LIMITS.MAX_EXERCISES } },
  });
  await Promise.all(
    remaining.map((exercise, position) =>
      tx.learningTopicDraftExercise.update({
        where: topicDraftMembership(topicId, exercise.testId),
        data: { position },
      }),
    ),
  );
}

// Removing a test from a topic draft is a draft edit, so the draft revision moves on.
export async function detachTestFromTopicDraft(
  tx: Prisma.TransactionClient,
  topicId: string,
  testId: string,
): Promise<void> {
  const membership = await tx.learningTopicDraftExercise.findUnique({
    where: topicDraftMembership(topicId, testId),
    select: { position: true },
  });
  if (membership === null) return;
  await removeTopicDraftMembership(tx, topicId, testId);
  await tx.learningTopicDraft.update({
    where: { topicId },
    data: { revision: { increment: 1 } },
  });
}
