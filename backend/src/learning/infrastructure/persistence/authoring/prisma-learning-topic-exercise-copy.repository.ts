import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import type {
  CopiedLearningTestToTopic,
  LearningTopicExerciseCopyRepositoryPort,
} from '../../../application/ports/authoring/learning-topic-exercise-copy.repository.port';
import type { CopyLearningTestToTopicCommand } from '../../../application/commands/authoring/copy-learning-test-to-topic.command';
import type { CopyPublishedTopicExerciseToTopicCommand } from '../../../application/commands/authoring/copy-published-topic-exercise-to-topic.command';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../../domain/enums/learning-test-copy-snapshot';
import { toLearningTestDraftContentFromPersistence } from '../mappers/learning-test-content.persistence-mapper';
import { cloneLearningTestDraftContent } from '../../../domain/tests/clone-learning-test-draft-content';
import { canAppendLearningTopicExercise } from '../../../domain/topics/learning-topic-exercise-capacity';
import { isActiveTopicOwnedBy } from '../learning-topic-ownership';
import {
  recordUserOperation,
  replayUserOperation,
  runIdempotentUserOperation,
  userOperation,
  type UserOperation,
} from '../learning-user-operation-receipt';
import { toPersistedQuestionConfiguration } from '../mappers/learning-question-configuration.persistence-mapper';
import { orderIdsForLocking } from '../learning-lock-order';
import { lockActiveUser } from '@common/persistence/lock-active-user';

const OPERATION_NAME = 'COPY_TEST_TO_TOPIC';
const TOPIC_EXERCISE_OPERATION_NAME = 'COPY_TOPIC_EXERCISE_TO_TOPIC';
const FIRST_EXERCISE_POSITION = 0;

type CopySourceAccess = {
  readonly visibility: string | null;
  readonly publishedAt: Date | null;
};

function isPublishedPublicSource(source: CopySourceAccess): boolean {
  return source.visibility === LEARNING_TEST_VISIBILITY.PUBLIC && source.publishedAt !== null;
}

function isForeignPublicPublishedCopy(
  source: CopySourceAccess,
  snapshot: CopyLearningTestToTopicCommand['sourceSnapshot'],
): boolean {
  return isPublishedPublicSource(source) && snapshot === LEARNING_TEST_COPY_SNAPSHOT.PUBLISHED;
}

type CopySourceTopic = {
  readonly visibility: string;
  readonly publishedAt: Date | null;
  readonly currentVersionId: string | null;
  readonly deletedAt: Date | null;
};

function isPublishedPublicTopic(topic: CopySourceTopic | null): topic is CopySourceTopic {
  if (topic?.deletedAt !== null) return false;
  return isPublishedPublicSource(topic) && topic.currentVersionId !== null;
}

type CopyDestination = Pick<CopyLearningTestToTopicCommand, 'actorUserId' | 'topicId'>;

function nextExercisePosition(lastExercise: { readonly position: number } | null): number {
  return lastExercise === null ? FIRST_EXERCISE_POSITION : lastExercise.position + 1;
}
type SelectedTopicExercise = {
  readonly testVersion: {
    readonly testId: string;
    readonly test: { readonly deletedAt: Date | null };
  };
};

function isActiveExerciseOf<T extends SelectedTopicExercise>(
  exercise: T | null,
  testId: string,
): exercise is T {
  if (exercise?.testVersion.testId !== testId) return false;
  return exercise.testVersion.test.deletedAt === null;
}
const copyReceiptOutcomeSchema = z
  .object({
    topicId: z.string().min(1),
    testId: z.string().min(1),
    revision: z.number().int().nonnegative(),
  })
  .strict();

const learningTestCopyContentSelect = {
  schemaVersion: true,
  title: true,
  description: true,
  groups: {
    orderBy: { position: 'asc' },
    select: {
      groupKey: true,
      title: true,
      instruction: true,
      material: true,
      questions: {
        orderBy: { position: 'asc' },
        select: {
          questionKey: true,
          kind: true,
          prompt: true,
          configuration: true,
          solution: true,
          explanation: true,
        },
      },
    },
  },
} satisfies Prisma.LearningTestDraftSelect;

@Injectable()
export class PrismaLearningTopicExerciseCopyRepository implements LearningTopicExerciseCopyRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async copyIntoOwnedTopic(
    input: CopyLearningTestToTopicCommand,
  ): Promise<CopiedLearningTestToTopic> {
    const operation = userOperation({
      actorUserId: input.actorUserId,
      operationName: OPERATION_NAME,
      operationId: input.operationId,
      payload: {
        topicId: input.topicId,
        sourceTestId: input.sourceTestId,
        sourceSnapshot: input.sourceSnapshot,
        expectedSourceRevision: input.expectedSourceRevision,
        expectedTopicRevision: input.expectedTopicRevision,
      },
      outcomeSchema: copyReceiptOutcomeSchema,
    });
    return runIdempotentUserOperation(this.prisma, operation, (tx) =>
      this.copyWithinTransaction(tx, input, operation),
    );
  }

  async copyPublishedTopicExerciseIntoOwnedTopic(
    input: CopyPublishedTopicExerciseToTopicCommand,
  ): Promise<CopiedLearningTestToTopic> {
    const operation = userOperation({
      actorUserId: input.actorUserId,
      operationName: TOPIC_EXERCISE_OPERATION_NAME,
      operationId: input.operationId,
      payload: {
        destinationTopicId: input.destinationTopicId,
        sourceTopicId: input.sourceTopicId,
        sourceTopicVersion: input.sourceTopicVersion,
        sourceTestId: input.sourceTestId,
        expectedDestinationRevision: input.expectedDestinationRevision,
      },
      outcomeSchema: copyReceiptOutcomeSchema,
    });
    return runIdempotentUserOperation(this.prisma, operation, (tx) =>
      this.copyTopicExerciseWithinTransaction(tx, input, operation),
    );
  }

  private async copyTopicExerciseWithinTransaction(
    tx: Prisma.TransactionClient,
    input: CopyPublishedTopicExerciseToTopicCommand,
    operation: UserOperation<CopiedLearningTestToTopic>,
  ): Promise<CopiedLearningTestToTopic> {
    if (!(await lockActiveUser(tx, input.actorUserId))) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    const selected = await this.findSelectedTopicExercise(tx, input);
    await tx.$queryRaw`
      SELECT "id"
      FROM "learning_test_lineage"
      WHERE "id" = ${selected.rootId}
      FOR UPDATE
    `;
    for (const topicId of orderIdsForLocking([input.sourceTopicId, input.destinationTopicId])) {
      await tx.$queryRaw`
        SELECT "id"
        FROM "learning_topics"
        WHERE "id" = ${topicId}
        FOR UPDATE
      `;
    }
    const { sourceTopic, destinationRevision } = await this.authorizeTopicExerciseCopy(tx, input);
    const exercise = await this.loadTopicExercise(tx, input, selected.topicVersionId);

    const replayed = await replayUserOperation(tx, operation);
    if (replayed !== null) return replayed;

    if (sourceTopic.currentVersionId !== selected.topicVersionId) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_SOURCE_VERSION_CONFLICT);
    }
    if (destinationRevision !== input.expectedDestinationRevision) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }

    const version = exercise.testVersion;
    const copyContent = cloneLearningTestDraftContent(
      toLearningTestDraftContentFromPersistence({
        schemaVersion: version.schemaVersion,
        title: version.title,
        description: version.description,
        groups: version.groups,
      }),
      randomUUID,
    );
    const savedTopic = await this.appendCopiedExercise(
      tx,
      { actorUserId: input.actorUserId, topicId: input.destinationTopicId },
      version.test,
      copyContent,
    );
    if (version.mediaUses.length > 0) {
      await tx.learningMediaUse.createMany({
        data: version.mediaUses.map(({ assetId }) => ({ assetId, testDraftId: savedTopic.copyId })),
      });
    }

    return recordUserOperation(tx, operation, {
      topicId: input.destinationTopicId,
      testId: savedTopic.copyId,
      revision: savedTopic.revision,
    });
  }

  private async findSelectedTopicExercise(
    tx: Prisma.TransactionClient,
    input: CopyPublishedTopicExerciseToTopicCommand,
  ): Promise<{ readonly topicVersionId: string; readonly rootId: string }> {
    const topicVersion = await tx.learningTopicVersion.findUnique({
      where: {
        topicId_versionNumber: {
          topicId: input.sourceTopicId,
          versionNumber: input.sourceTopicVersion,
        },
      },
      select: { id: true },
    });
    if (topicVersion === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    const exercise = await tx.learningTopicVersionExercise.findUnique({
      where: {
        topicVersionId_testId: { topicVersionId: topicVersion.id, testId: input.sourceTestId },
      },
      select: {
        testVersion: {
          select: { testId: true, test: { select: { lineage: { select: { rootId: true } } } } },
        },
      },
    });
    if (exercise?.testVersion.testId !== input.sourceTestId) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    return { topicVersionId: topicVersion.id, rootId: exercise.testVersion.test.lineage.rootId };
  }

  private async authorizeTopicExerciseCopy(
    tx: Prisma.TransactionClient,
    input: CopyPublishedTopicExerciseToTopicCommand,
  ): Promise<{ readonly sourceTopic: CopySourceTopic; readonly destinationRevision: number }> {
    const [sourceTopic, destinationTopic] = await Promise.all([
      tx.learningTopic.findUnique({
        where: { id: input.sourceTopicId },
        select: { visibility: true, currentVersionId: true, publishedAt: true, deletedAt: true },
      }),
      tx.learningTopic.findUnique({
        where: { id: input.destinationTopicId },
        select: { ownerUserId: true, deletedAt: true, draft: { select: { revision: true } } },
      }),
    ]);
    if (!isPublishedPublicTopic(sourceTopic)) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    if (
      !isActiveTopicOwnedBy(destinationTopic, input.actorUserId) ||
      destinationTopic.draft === null
    ) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    const [sourceRestriction, destinationRestriction] = await Promise.all([
      this.findActiveTopicRestriction(tx, input.sourceTopicId),
      this.findActiveTopicRestriction(tx, input.destinationTopicId),
    ]);
    if (sourceRestriction !== null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    if (destinationRestriction !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
    }
    return { sourceTopic, destinationRevision: destinationTopic.draft.revision };
  }

  private findActiveTopicRestriction(tx: Prisma.TransactionClient, topicId: string) {
    return tx.learningTopicRestriction.findFirst({
      where: { topicId, liftedAt: null },
      select: { caseId: true },
    });
  }

  private async loadTopicExercise(
    tx: Prisma.TransactionClient,
    input: CopyPublishedTopicExerciseToTopicCommand,
    topicVersionId: string,
  ) {
    const exercise = await tx.learningTopicVersionExercise.findUnique({
      where: { topicVersionId_testId: { topicVersionId, testId: input.sourceTestId } },
      select: {
        testVersion: {
          select: {
            testId: true,
            ...learningTestCopyContentSelect,
            mediaUses: { select: { assetId: true } },
            test: {
              select: { deletedAt: true, lineageId: true, lineage: { select: { rootId: true } } },
            },
          },
        },
      },
    });
    if (!isActiveExerciseOf(exercise, input.sourceTestId)) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    const testRestriction = await tx.learningTestRestriction.findFirst({
      where: { lineageId: exercise.testVersion.test.lineageId, liftedAt: null },
      select: { caseId: true },
    });
    if (testRestriction !== null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    return exercise;
  }

  private async copyWithinTransaction(
    tx: Prisma.TransactionClient,
    input: CopyLearningTestToTopicCommand,
    operation: UserOperation<CopiedLearningTestToTopic>,
  ): Promise<CopiedLearningTestToTopic> {
    if (!(await lockActiveUser(tx, input.actorUserId))) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    const sourceReference = await tx.learningTest.findUnique({
      where: { id: input.sourceTestId },
      select: { lineage: { select: { rootId: true } } },
    });
    if (sourceReference === null) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }

    await tx.$queryRaw`
          SELECT "id"
          FROM "learning_test_lineage"
          WHERE "id" = ${sourceReference.lineage.rootId}
          FOR UPDATE
        `;
    const { topic, source, isOwner } = await this.lockAndAuthorizeCopy(
      tx,
      input,
      sourceReference.lineage.rootId,
    );

    const replayed = await replayUserOperation(tx, operation);
    if (replayed !== null) return replayed;

    if (topic.draft.revision !== input.expectedTopicRevision) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }

    const sourceContent = await this.loadSourceContent(tx, input, source, isOwner);
    const sourceDraftContent = toLearningTestDraftContentFromPersistence({
      schemaVersion: sourceContent.schemaVersion,
      title: sourceContent.title,
      description: sourceContent.description,
      groups: sourceContent.groups,
    });
    const copyContent = cloneLearningTestDraftContent(sourceDraftContent, randomUUID);
    const savedTopic = await this.appendCopiedExercise(tx, input, source, copyContent);

    return recordUserOperation(tx, operation, {
      topicId: input.topicId,
      testId: savedTopic.copyId,
      revision: savedTopic.revision,
    });
  }

  private async lockAndAuthorizeCopy(
    tx: Prisma.TransactionClient,
    input: CopyLearningTestToTopicCommand,
    sourceRootId: string,
  ) {
    await tx.$queryRaw`
      SELECT "id"
      FROM "learning_topics"
      WHERE "id" = ${input.topicId}
      FOR UPDATE
    `;
    const topic = await tx.learningTopic.findUnique({
      where: { id: input.topicId },
      select: {
        ownerUserId: true,
        deletedAt: true,
        draft: { select: { revision: true } },
      },
    });
    if (!isActiveTopicOwnedBy(topic, input.actorUserId) || topic.draft === null) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    const topicRestriction = await tx.learningTopicRestriction.findFirst({
      where: { topicId: input.topicId, liftedAt: null },
      select: { caseId: true },
    });
    if (topicRestriction !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
    }

    await tx.$queryRaw`
      SELECT "id"
      FROM "learning_tests"
      WHERE "id" = ${input.sourceTestId}
      FOR UPDATE
    `;
    const source = await tx.learningTest.findUnique({
      where: { id: input.sourceTestId },
      select: {
        ownerUserId: true,
        visibility: true,
        currentVersionId: true,
        publishedAt: true,
        deletedAt: true,
        topicId: true,
        lineageId: true,
        lineage: { select: { rootId: true } },
      },
    });
    if (source === null || source.deletedAt !== null || source.topicId !== null) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    if (source.lineage.rootId !== sourceRootId) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
    }
    const isOwner = source.ownerUserId === input.actorUserId;
    if (!isOwner && !isForeignPublicPublishedCopy(source, input.sourceSnapshot)) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    const sourceRestriction = await tx.learningTestRestriction.findFirst({
      where: { lineageId: source.lineageId, liftedAt: null },
      select: { caseId: true },
    });
    if (sourceRestriction !== null) {
      if (!isOwner) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
      throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
    }
    return { topic, source, isOwner };
  }

  private async loadSourceContent(
    tx: Prisma.TransactionClient,
    input: CopyLearningTestToTopicCommand,
    source: {
      readonly currentVersionId: string | null;
      readonly publishedAt: Date | null;
    },
    isOwner: boolean,
  ) {
    const draftSource = input.sourceSnapshot === LEARNING_TEST_COPY_SNAPSHOT.DRAFT;
    if (draftSource && !isOwner) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    if (draftSource) {
      const draft = await tx.learningTestDraft.findUnique({
        where: { testId: input.sourceTestId },
        select: { revision: true, ...learningTestCopyContentSelect },
      });
      if (draft === null) throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
      if (draft.revision !== input.expectedSourceRevision) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_SOURCE_REVISION_CONFLICT);
      }
      return draft;
    }

    if (source.publishedAt === null || source.currentVersionId === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
    }
    const version = await tx.learningTestVersion.findUnique({
      where: { id: source.currentVersionId },
      select: { testId: true, versionNumber: true, ...learningTestCopyContentSelect },
    });
    if (version === null || version.testId !== input.sourceTestId) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
    }
    if (version.versionNumber !== input.expectedSourceRevision) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_SOURCE_REVISION_CONFLICT);
    }
    return version;
  }

  private async appendCopiedExercise(
    tx: Prisma.TransactionClient,
    input: CopyDestination,
    source: { readonly lineageId: string; readonly lineage: { readonly rootId: string } },
    copyContent: ReturnType<typeof cloneLearningTestDraftContent>,
  ) {
    const exerciseCount = await tx.learningTopicDraftExercise.count({
      where: { topicId: input.topicId },
    });
    if (!canAppendLearningTopicExercise(exerciseCount)) {
      throw new BadRequestException(LEARNING_ERRORS.TOPIC_EXERCISES_LIMIT_EXCEEDED);
    }
    const lastExercise = await tx.learningTopicDraftExercise.findFirst({
      where: { topicId: input.topicId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    const copyId = randomUUID();
    const lineageId = randomUUID();
    const position = nextExercisePosition(lastExercise);
    await tx.learningLineage.create({
      data: {
        id: lineageId,
        parentId: source.lineageId,
        rootId: source.lineage.rootId,
      },
    });
    await tx.learningLineage.update({
      where: { id: source.lineage.rootId },
      data: { treeRevision: { increment: 1 } },
    });
    await tx.learningTest.create({
      data: {
        id: copyId,
        ownerUserId: input.actorUserId,
        topicId: input.topicId,
        lineageId,
        visibility: null,
        draft: {
          create: {
            title: copyContent.title,
            description: copyContent.description,
            schemaVersion: copyContent.schemaVersion,
            groups: {
              create: copyContent.groups.map((group, groupPosition) => ({
                groupKey: group.groupId,
                position: groupPosition,
                title: group.title,
                instruction: group.instruction,
                material: group.material,
                questions: {
                  create: group.questions.map((question, questionPosition) => ({
                    questionKey: question.questionId,
                    position: questionPosition,
                    kind: question.kind,
                    prompt: question.prompt,
                    configuration: toPersistedQuestionConfiguration(question),
                    solution: question.solution,
                    explanation: question.explanation,
                  })),
                },
              })),
            },
          },
        },
        topicDraftExercise: {
          create: { topicId: input.topicId, position },
        },
      },
    });
    const savedTopic = await tx.learningTopicDraft.update({
      where: { topicId: input.topicId },
      data: { revision: { increment: 1 } },
      select: { revision: true },
    });
    await tx.learningTopic.update({
      where: { id: input.topicId },
      data: { updatedAt: new Date() },
    });
    return { copyId, revision: savedTopic.revision };
  }
}
