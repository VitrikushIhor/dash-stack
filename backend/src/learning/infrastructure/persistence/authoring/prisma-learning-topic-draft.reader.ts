import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { ForbiddenException, NotFoundException } from '@common/exceptions/domain.exception';
import {
  LEARNING_TOPIC_DRAFT_EXERCISE_STATUS,
  type LearningTopicDraftExerciseStatus,
  type LearningTopicDraftExerciseView,
  type LearningTopicDraftView,
} from '../../../application/dto/authoring/learning-topic-draft-view';
import type { LearningTopicDraftReaderPort } from '../../../application/ports/authoring/learning-topic-draft-reader.port';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import { isReviewableVisibility } from '../../../domain/moderation/learning-moderation-review.policy';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { isActiveTopicOwnedBy } from '../learning-topic-ownership';
import { toLearningTopicDraftContentFromPersistence } from '../mappers/learning-topic-draft.persistence-mapper';

type TransactionClient = Prisma.TransactionClient;

type ExercisePosition = {
  readonly testId: string;
  readonly position: number;
};

type ExerciseTest = {
  readonly id: string;
  readonly lineageId: string;
  readonly deletedAt: Date | null;
};

type ExerciseAvailability = {
  readonly testsById: ReadonlyMap<string, ExerciseTest>;
  readonly restrictedLineages: ReadonlySet<string>;
  readonly titles: ReadonlyMap<string, string>;
};

function positionsByTestId(exercises: readonly ExercisePosition[]): ReadonlyMap<string, number> {
  return new Map(exercises.map((exercise) => [exercise.testId, exercise.position]));
}

function exerciseStatus(
  test: ExerciseTest,
  restrictedLineages: ReadonlySet<string>,
): LearningTopicDraftExerciseStatus {
  if (restrictedLineages.has(test.lineageId))
    return LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.RESTRICTED;
  if (test.deletedAt !== null) return LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.DELETED;
  return LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.AVAILABLE;
}

function readPublishedExercises(
  tx: TransactionClient,
  currentVersionId: string | null,
): Promise<readonly ExercisePosition[]> {
  if (currentVersionId === null) return Promise.resolve([]);
  return tx.learningTopicVersionExercise.findMany({
    where: { topicVersionId: currentVersionId },
    orderBy: { position: 'asc' },
    select: { testId: true, position: true },
  });
}

async function readExerciseAvailability(
  tx: TransactionClient,
  testIds: readonly string[],
): Promise<ExerciseAvailability> {
  const tests =
    testIds.length === 0
      ? []
      : await tx.learningTest.findMany({
          where: { id: { in: [...testIds] } },
          select: { id: true, lineageId: true, deletedAt: true },
        });
  const restrictions =
    tests.length === 0
      ? []
      : await tx.learningTestRestriction.findMany({
          where: { lineageId: { in: tests.map((test) => test.lineageId) }, liftedAt: null },
          select: { lineageId: true },
        });
  const restrictedLineages = new Set(restrictions.map((restriction) => restriction.lineageId));
  const readableTestIds = tests
    .filter(
      (test) =>
        exerciseStatus(test, restrictedLineages) === LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.AVAILABLE,
    )
    .map((test) => test.id);
  const testDrafts =
    readableTestIds.length === 0
      ? []
      : await tx.learningTestDraft.findMany({
          where: { testId: { in: readableTestIds } },
          select: { testId: true, title: true },
        });
  return {
    testsById: new Map(tests.map((test) => [test.id, test])),
    restrictedLineages,
    titles: new Map(testDrafts.map((testDraft) => [testDraft.testId, testDraft.title])),
  };
}

async function readExerciseViews(
  tx: TransactionClient,
  draftExercises: readonly ExercisePosition[],
  currentVersionId: string | null,
): Promise<LearningTopicDraftExerciseView[]> {
  const draftPositions = positionsByTestId(draftExercises);
  const publishedPositions = positionsByTestId(await readPublishedExercises(tx, currentVersionId));
  const testIds = [...new Set([...draftPositions.keys(), ...publishedPositions.keys()])];
  const availability = await readExerciseAvailability(tx, testIds);
  return testIds.flatMap((testId) => {
    const test = availability.testsById.get(testId);
    if (test === undefined) return [];
    const status = exerciseStatus(test, availability.restrictedLineages);
    const isAvailable = status === LEARNING_TOPIC_DRAFT_EXERCISE_STATUS.AVAILABLE;
    return [
      {
        testId,
        title: isAvailable ? (availability.titles.get(testId) ?? null) : null,
        draftPosition: draftPositions.get(testId) ?? null,
        publishedPosition: publishedPositions.get(testId) ?? null,
        status,
      },
    ];
  });
}

@Injectable()
export class PrismaLearningTopicDraftReader implements LearningTopicDraftReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async getOwnedDraft(input: {
    readonly topicId: string;
    readonly actorUserId: string;
  }): Promise<LearningTopicDraftView> {
    return this.prisma.$transaction(
      async (tx) => {
        const topic = await tx.learningTopic.findUnique({
          where: { id: input.topicId },
          select: {
            ownerUserId: true,
            deletedAt: true,
            accessRevision: true,
            visibility: true,
            currentVersionId: true,
          },
        });
        if (!isActiveTopicOwnedBy(topic, input.actorUserId)) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
        }

        const restriction = await tx.learningTopicRestriction.findFirst({
          where: { topicId: input.topicId, liftedAt: null },
          select: { caseId: true },
        });
        if (restriction !== null) {
          throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
        }

        const draft = await tx.learningTopicDraft.findUnique({
          where: { topicId: input.topicId },
          select: {
            revision: true,
            schemaVersion: true,
            title: true,
            description: true,
            englishLevel: true,
            materials: true,
            exercises: {
              orderBy: { position: 'asc' },
              select: { testId: true, position: true },
            },
          },
        });
        if (draft === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
        }

        const content = toLearningTopicDraftContentFromPersistence({
          schemaVersion: draft.schemaVersion,
          title: draft.title,
          description: draft.description,
          englishLevel: draft.englishLevel,
          materials: draft.materials,
        });
        const exercises = await readExerciseViews(tx, draft.exercises, topic.currentVersionId);

        return {
          topicId: input.topicId,
          revision: draft.revision,
          accessRevision: topic.accessRevision,
          visibility: isReviewableVisibility(topic.visibility)
            ? topic.visibility
            : LEARNING_TEST_VISIBILITY.PRIVATE,
          content,
          exercises,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
