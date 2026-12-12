import type { Prisma } from '@prisma/client';
import { NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  type LearningTestOpeningAccess,
  canOpenLearningTest,
} from '../../domain/policies/learning-test-opening.policy';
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

// A standalone test follows its own visibility; an embedded test follows its topic's
// current publication.
export async function canAccessOpenedTest(
  tx: Prisma.TransactionClient,
  test: LearningTopicExerciseTestAccess & LearningTestOpeningAccess,
  actorUserId?: string,
): Promise<boolean> {
  if (test.topicId === null) return canOpenLearningTest(test, actorUserId);
  const access = await getCurrentTopicExerciseAccess(tx, test, actorUserId);
  return access.allowed;
}

export async function openableTopicExerciseVersionId(
  tx: Prisma.TransactionClient,
  test: LearningTopicExerciseTestAccess,
  topicId: string,
  actorUserId?: string,
): Promise<string> {
  if (test.topicId !== topicId) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
  }
  const access = await getCurrentTopicExerciseAccess(tx, test, actorUserId);
  if (!access.allowed || access.testVersionId === null) {
    throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
  }
  return access.testVersionId;
}
