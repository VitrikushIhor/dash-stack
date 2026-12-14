import type { Prisma } from '@prisma/client';
import { InternalErrorException } from '../../../../common/exceptions/domain.exception';
import type { ReviewedLearningTopicExercise } from '../../../application/dto/content-moderation/reviewed-learning-topic';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  LEARNING_MODERATION_CASE_SCOPE,
  LEARNING_MODERATION_CASE_STATE,
} from '../../../domain/moderation/learning-moderation';
import {
  activeTestRestrictionWhere,
  lineageBlockCaseWhere,
  testCaseWhere,
} from './learning-moderation-case-where';
import { toPublishedLearningTestVersionFromPersistence } from '../mappers/learning-test-content.persistence-mapper';
import { learningTestOpeningVersionSelect } from '../queries/learning-test-opening.select';

type PinnedExercise = { readonly testId: string; readonly testVersionId: string };

type ExerciseTest = {
  readonly id: string;
  readonly lineageId: string;
  readonly deletedAt: Date | null;
  readonly ownerUserId: string | null;
};

type RetainedCase = {
  readonly scope: string;
  readonly rootLineageId: string | null;
  readonly openedByUserId: string | null;
  readonly testRestrictions: readonly { readonly lineageId: string }[];
};

type ReviewableExercise = PinnedExercise & { readonly isRestricted: boolean };

export type TopicExerciseReviewContext = {
  readonly topicId: string;
  readonly actorUserId: string;
  readonly isTopicRetained: boolean;
};

export function actorTopicCaseWhere(
  actorUserId: string,
  topicId: string,
): Prisma.LearningModerationCaseWhereInput {
  return {
    openedByUserId: actorUserId,
    OR: [
      { topicId, state: LEARNING_MODERATION_CASE_STATE.OPEN },
      { topicRestrictions: { some: { topicId, liftedAt: null } } },
    ],
  };
}

function isCaseRelatedToTest(moderationCase: RetainedCase, test: ExerciseTest): boolean {
  const isTestCase =
    moderationCase.scope === LEARNING_MODERATION_CASE_SCOPE.TEST &&
    moderationCase.rootLineageId === test.lineageId;
  return (
    isTestCase ||
    moderationCase.testRestrictions.some(({ lineageId }) => lineageId === test.lineageId)
  );
}

// A deleted exercise stays visible only while something retains it, and never to a reviewer
// who owns it or opened a related case.
function isHiddenDeletedExercise(input: {
  readonly test: ExerciseTest;
  readonly relatedCases: readonly RetainedCase[];
  readonly isLineageRestricted: boolean;
  readonly hasActorTopicCase: boolean;
  readonly context: TopicExerciseReviewContext;
}): boolean {
  const { test, relatedCases, context } = input;
  const isRetained = [
    input.isLineageRestricted,
    relatedCases.length > 0,
    context.isTopicRetained,
  ].some(Boolean);
  const isRelatedToReviewer = [
    test.ownerUserId === context.actorUserId,
    input.hasActorTopicCase,
    relatedCases.some(({ openedByUserId }) => openedByUserId === context.actorUserId),
  ].some(Boolean);
  return !isRetained || isRelatedToReviewer;
}

async function readExerciseTests(
  transaction: Prisma.TransactionClient,
  exercises: readonly PinnedExercise[],
): Promise<ExerciseTest[]> {
  if (exercises.length === 0) return [];
  return transaction.learningTest.findMany({
    where: { id: { in: exercises.map(({ testId }) => testId) } },
    select: {
      id: true,
      lineageId: true,
      deletedAt: true,
      ownerUserId: true,
    },
  });
}

async function readRestrictedLineages(
  transaction: Prisma.TransactionClient,
  tests: readonly ExerciseTest[],
): Promise<Set<string>> {
  if (tests.length === 0) return new Set();
  const restrictions = await transaction.learningTestRestriction.findMany({
    where: { lineageId: { in: tests.map(({ lineageId }) => lineageId) }, liftedAt: null },
    select: { lineageId: true },
  });
  return new Set(restrictions.map(({ lineageId }) => lineageId));
}

async function hasActorTopicCase(
  transaction: Prisma.TransactionClient,
  deletedTests: readonly ExerciseTest[],
  context: TopicExerciseReviewContext,
): Promise<boolean> {
  if (deletedTests.length === 0 || !context.isTopicRetained) return false;
  const actorCase = await transaction.learningModerationCase.findFirst({
    where: actorTopicCaseWhere(context.actorUserId, context.topicId),
    select: { id: true },
  });
  return actorCase !== null;
}

async function readRetainedCases(
  transaction: Prisma.TransactionClient,
  deletedTests: readonly ExerciseTest[],
): Promise<RetainedCase[]> {
  if (deletedTests.length === 0) return [];
  const deletedLineages = deletedTests.map(({ lineageId }) => lineageId);
  const lineageIds = { in: deletedLineages };
  const now = new Date();
  return transaction.learningModerationCase.findMany({
    where: {
      OR: [
        lineageBlockCaseWhere(lineageIds, now),
        testCaseWhere(lineageIds, now),
        activeTestRestrictionWhere(lineageIds),
      ],
    },
    select: {
      scope: true,
      rootLineageId: true,
      openedByUserId: true,
      testRestrictions: {
        where: { lineageId: { in: deletedLineages } },
        select: { lineageId: true },
      },
    },
  });
}

async function readReviewedVersions(
  transaction: Prisma.TransactionClient,
  exercises: readonly ReviewableExercise[],
): Promise<ReviewedLearningTopicExercise[]> {
  if (exercises.length === 0) return [];
  const versions = await transaction.learningTestVersion.findMany({
    where: { OR: exercises.map(({ testVersionId, testId }) => ({ id: testVersionId, testId })) },
    select: { ...learningTestOpeningVersionSelect, testId: true, versionNumber: true },
  });
  const versionsById = new Map(versions.map((version) => [version.id, version]));
  return exercises.map((exercise) => {
    const version = versionsById.get(exercise.testVersionId);
    if (version?.testId !== exercise.testId) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
    }
    const { content } = toPublishedLearningTestVersionFromPersistence({
      id: version.id,
      schemaVersion: version.schemaVersion,
      title: version.title,
      description: version.description,
      groups: version.groups,
    });
    return {
      testId: exercise.testId,
      versionNumber: version.versionNumber,
      isRestricted: exercise.isRestricted,
      content,
    };
  });
}

export async function reviewTopicExercises(
  transaction: Prisma.TransactionClient,
  exercises: readonly PinnedExercise[],
  context: TopicExerciseReviewContext,
): Promise<ReviewedLearningTopicExercise[]> {
  const tests = await readExerciseTests(transaction, exercises);
  const testsById = new Map(tests.map((test) => [test.id, test]));
  const restrictedLineages = await readRestrictedLineages(transaction, tests);
  const deletedTests = tests.filter(({ deletedAt }) => deletedAt !== null);
  const actorHasTopicCase = await hasActorTopicCase(transaction, deletedTests, context);
  const retainedCases = await readRetainedCases(transaction, deletedTests);

  const reviewable = exercises.flatMap((exercise): ReviewableExercise[] => {
    const test = testsById.get(exercise.testId);
    if (test === undefined) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
    }
    const isLineageRestricted = restrictedLineages.has(test.lineageId);
    const isHidden =
      test.deletedAt !== null &&
      isHiddenDeletedExercise({
        test,
        relatedCases: retainedCases.filter((moderationCase) =>
          isCaseRelatedToTest(moderationCase, test),
        ),
        isLineageRestricted,
        hasActorTopicCase: actorHasTopicCase,
        context,
      });
    return isHidden ? [] : [{ ...exercise, isRestricted: isLineageRestricted }];
  });
  return readReviewedVersions(transaction, reviewable);
}
