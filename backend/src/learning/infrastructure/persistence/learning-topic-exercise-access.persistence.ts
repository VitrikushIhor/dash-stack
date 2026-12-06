import type { Prisma } from '@prisma/client';
import { canOpenLearningTopicExercise } from '../../domain/policies/learning-topic-exercise-opening.policy';

export type LearningTopicExerciseTestAccess = {
  readonly id: string;
  readonly topicId: string | null;
  readonly ownerUserId: string | null;
  readonly visibility: string | null;
  readonly deletedAt: Date | null;
};

export type CurrentTopicExerciseAccess = {
  readonly allowed: boolean;
  readonly testVersionId: string | null;
};

export async function getCurrentTopicExerciseAccess(
  tx: Prisma.TransactionClient,
  test: LearningTopicExerciseTestAccess,
  actorUserId?: string,
): Promise<CurrentTopicExerciseAccess> {
  if (test.topicId === null) return { allowed: false, testVersionId: null };
  const topic = await tx.learningTopic.findUnique({
    where: { id: test.topicId },
    select: {
      ownerUserId: true,
      visibility: true,
      deletedAt: true,
      publishedAt: true,
      currentVersionId: true,
    },
  });
  if (topic === null || topic.currentVersionId === null)
    return { allowed: false, testVersionId: null };

  const [restriction, membership] = await Promise.all([
    tx.learningTopicRestriction.findFirst({
      where: { topicId: test.topicId, liftedAt: null },
      select: { caseId: true },
    }),
    tx.learningTopicVersionExercise.findUnique({
      where: {
        topicVersionId_testId: { topicVersionId: topic.currentVersionId, testId: test.id },
      },
      select: { testVersionId: true },
    }),
  ]);

  const allowed = canOpenLearningTopicExercise(
    {
      ...topic,
      topicId: test.topicId,
      topicHasActiveRestriction: restriction !== null,
      testTopicId: test.topicId,
      testDeletedAt: test.deletedAt,
      isMemberOfCurrentPublication: membership !== null,
    },
    actorUserId,
  );
  return { allowed, testVersionId: membership?.testVersionId ?? null };
}
