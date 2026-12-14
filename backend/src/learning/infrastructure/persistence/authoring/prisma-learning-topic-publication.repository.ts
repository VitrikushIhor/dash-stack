import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from 'nestjs-prisma';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import type {
  LearningTopicPublicationRepositoryPort,
  PublishLearningTopicInput,
  PublishedLearningTopic,
} from '../../../application/ports/authoring/learning-topic-publication.repository.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { publishLearningTestContent } from '../../../domain/tests/publish-learning-test-content';
import { extractLearningMaterialAssetIds } from '../../../domain/documents/learning-material-document-assets';
import { parseLearningTopicDraft } from '../../../application/validation/authoring/learning-topic-draft.schema';
import type { LearningTopicDraftContent } from '../../../domain/topics/learning-topic-content.types';
import { toLearningTestDraftContentFromPersistence } from '../mappers/learning-test-content.persistence-mapper';
import { createLearningTestVersion, nextVersionNumber } from './create-learning-test-version';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import { isActiveTopicOwnedBy } from '../learning-topic-ownership';
import { assertOwnedReadyAssets, lockAssets } from '../learning-media-asset-locks';
import {
  readLearningAuthoringReceipt,
  writeLearningAuthoringReceipt,
} from '../learning-authoring-receipt';
import { lockActiveUser } from '@common/persistence/lock-active-user';

const PUBLICATION_TRANSACTION_MAX_WAIT_MS = 5_000;
const PUBLICATION_TRANSACTION_TIMEOUT_MS = 30_000;

const publicationOutcomeSchema = z
  .object({ topicId: z.string().min(1), versionNumber: z.number().int().positive() })
  .strict();

const topicAccessSelect = {
  ownerUserId: true,
  deletedAt: true,
  currentVersionId: true,
  publishedAt: true,
  draft: {
    select: {
      revision: true,
      exercises: {
        orderBy: { position: 'asc' },
        select: {
          testId: true,
          test: {
            select: {
              ownerUserId: true,
              deletedAt: true,
              topicId: true,
              lineageId: true,
              lineage: { select: { rootId: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.LearningTopicSelect;

const topicContentSelect = {
  draft: {
    select: {
      revision: true,
      schemaVersion: true,
      title: true,
      description: true,
      englishLevel: true,
      materials: true,
      exercises: {
        orderBy: { position: 'asc' },
        select: {
          testId: true,
          position: true,
          test: {
            select: {
              publishedAt: true,
              draft: {
                select: {
                  revision: true,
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
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.LearningTopicSelect;

type TopicAccessSnapshot = Prisma.LearningTopicGetPayload<{
  select: typeof topicAccessSelect;
}>;
type TopicContentSnapshot = Prisma.LearningTopicGetPayload<{
  select: typeof topicContentSelect;
}>;
type TopicAccessWithDraft = Omit<TopicAccessSnapshot, 'draft'> & {
  draft: NonNullable<TopicAccessSnapshot['draft']>;
};
type TopicContentWithDraft = Omit<TopicContentSnapshot, 'draft'> & {
  draft: NonNullable<TopicContentSnapshot['draft']>;
};

@Injectable()
export class PrismaLearningTopicPublicationRepository implements LearningTopicPublicationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async publishOwnedTopic(input: PublishLearningTopicInput): Promise<PublishedLearningTopic> {
    return this.prisma.$transaction((tx) => this.publishWithinTransaction(tx, input), {
      maxWait: PUBLICATION_TRANSACTION_MAX_WAIT_MS,
      timeout: PUBLICATION_TRANSACTION_TIMEOUT_MS,
    });
  }

  private async publishWithinTransaction(
    tx: Prisma.TransactionClient,
    input: PublishLearningTopicInput,
  ): Promise<PublishedLearningTopic> {
    const topic = await this.lockAndAuthorizeTopic(tx, input);
    const receipt = await readLearningAuthoringReceipt(tx, input.claims);
    if (receipt !== null) return this.parseReceipt(receipt);
    if (topic.draft.revision !== input.expectedRevision) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }

    const topicContent = await this.readTopicContent(tx, input, topic);
    const publishedTopic = this.parseStoredTopicDraft({
      schemaVersion: topicContent.draft.schemaVersion,
      title: topicContent.draft.title,
      description: topicContent.draft.description,
      englishLevel: topicContent.draft.englishLevel,
      materials: topicContent.draft.materials,
    });
    const materialAssetIds = extractLearningMaterialAssetIds(publishedTopic.materials);
    await lockAssets(tx, [...materialAssetIds].sort(compareIds));
    await assertOwnedReadyAssets(tx, materialAssetIds, input.actorUserId);
    const publishedExercises = await this.publishIncludedExercises(tx, topicContent);
    const outcome = await this.createTopicVersion(
      tx,
      input.topicId,
      publishedTopic,
      publishedExercises,
      materialAssetIds,
    );
    await this.detachRemovedExercises(tx, input.topicId, topic, publishedExercises);
    await tx.learningTopic.update({
      where: { id: input.topicId },
      data: {
        currentVersionId: outcome.versionId,
        publishedAt: topic.publishedAt ?? new Date(),
        updatedAt: new Date(),
      },
    });
    const receiptOutcome = { topicId: input.topicId, versionNumber: outcome.versionNumber };
    await writeLearningAuthoringReceipt(tx, input.claims, receiptOutcome);
    return receiptOutcome;
  }

  private async lockAndAuthorizeTopic(
    tx: Prisma.TransactionClient,
    input: PublishLearningTopicInput,
  ): Promise<TopicAccessWithDraft> {
    if (!(await lockActiveUser(tx, input.actorUserId))) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
    }

    const initialTopic = await tx.learningTopic.findUnique({
      where: { id: input.topicId },
      select: topicAccessSelect,
    });
    if (!hasOwnedActiveDraft(initialTopic, input.actorUserId)) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
    }

    const initialExerciseIds = initialTopic.draft.exercises.map((exercise) => exercise.testId);
    const rootIds = [
      ...new Set(initialTopic.draft.exercises.map((exercise) => exercise.test.lineage.rootId)),
    ].sort(compareIds);
    await this.lockLineageRoots(tx, rootIds);
    await this.lockTopic(tx, input.topicId);

    const topic = await tx.learningTopic.findUnique({
      where: { id: input.topicId },
      select: topicAccessSelect,
    });
    if (!hasOwnedActiveDraft(topic, input.actorUserId)) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
    }
    const currentExerciseIds = topic.draft.exercises.map((exercise) => exercise.testId);
    if (!sameIds(initialExerciseIds, currentExerciseIds)) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }
    await this.verifyPublishAccess(tx, topic, input);
    return topic;
  }

  private async readTopicContent(
    tx: Prisma.TransactionClient,
    input: PublishLearningTopicInput,
    topic: TopicAccessWithDraft,
  ): Promise<TopicContentWithDraft> {
    const content = await tx.learningTopic.findUnique({
      where: { id: input.topicId },
      select: topicContentSelect,
    });
    if (content === null || content.draft === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
    }
    if (
      !sameIds(
        topic.draft.exercises.map((exercise) => exercise.testId),
        content.draft.exercises.map((exercise) => exercise.testId),
      )
    ) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }
    return content;
  }

  private async verifyPublishAccess(
    tx: Prisma.TransactionClient,
    topic: TopicAccessWithDraft,
    input: PublishLearningTopicInput,
  ): Promise<void> {
    const activeTopicRestriction = await tx.learningTopicRestriction.findFirst({
      where: { topicId: input.topicId, liftedAt: null },
      select: { caseId: true },
    });
    if (activeTopicRestriction !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
    }
    const exerciseIds = topic.draft.exercises.map((exercise) => exercise.testId);
    await this.lockTests(tx, exerciseIds);
    const lineageIds = [
      ...new Set(topic.draft.exercises.map((exercise) => exercise.test.lineageId)),
    ];
    for (const exercise of topic.draft.exercises) {
      const { test } = exercise;
      if (!isActiveTopicExerciseOf(test, input)) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
      }
    }
    if (lineageIds.length === 0) return;
    const restriction = await tx.learningTestRestriction.findFirst({
      where: { lineageId: { in: lineageIds }, liftedAt: null },
      select: { caseId: true },
    });
    if (restriction !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
    }
  }

  private async publishIncludedExercises(
    tx: Prisma.TransactionClient,
    topic: TopicContentWithDraft,
  ): Promise<{ testId: string; testVersionId: string; position: number }[]> {
    const results = await Promise.allSettled(
      topic.draft.exercises.map((exercise) => this.publishIncludedExercise(tx, exercise)),
    );
    return results.map((result) => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
  }

  private async publishIncludedExercise(
    tx: Prisma.TransactionClient,
    exercise: TopicContentWithDraft['draft']['exercises'][number],
  ): Promise<{ testId: string; testVersionId: string; position: number }> {
    const sourceDraft = exercise.test.draft;
    if (sourceDraft === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
    }
    const draftContent = toLearningTestDraftContentFromPersistence({
      schemaVersion: sourceDraft.schemaVersion,
      title: sourceDraft.title,
      description: sourceDraft.description,
      groups: sourceDraft.groups,
    });
    const publishedContent = publishLearningTestContent(draftContent);
    const previousVersion = await tx.learningTestVersion.findFirst({
      where: { testId: exercise.testId },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });
    const testVersion = await createLearningTestVersion(tx, {
      testId: exercise.testId,
      versionNumber: nextVersionNumber(previousVersion),
      content: publishedContent,
    });
    await tx.learningTest.update({
      where: { id: exercise.testId },
      data: {
        currentVersionId: testVersion.id,
        publishedAt: exercise.test.publishedAt ?? new Date(),
      },
    });
    return {
      testId: exercise.testId,
      testVersionId: testVersion.id,
      position: exercise.position,
    };
  }

  private async createTopicVersion(
    tx: Prisma.TransactionClient,
    topicId: string,
    content: LearningTopicDraftContent,
    exercises: { testId: string; testVersionId: string; position: number }[],
    assetIds: readonly string[],
  ): Promise<{ versionId: string; versionNumber: number }> {
    const previousVersion = await tx.learningTopicVersion.findFirst({
      where: { topicId },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });
    const versionNumber = nextVersionNumber(previousVersion);
    const topicVersion = await tx.learningTopicVersion.create({
      data: {
        topicId,
        versionNumber,
        title: content.title,
        description: content.description,
        englishLevel: content.englishLevel,
        schemaVersion: content.schemaVersion,
        materials: content.materials,
        exercises: { create: exercises },
      },
      select: { id: true },
    });
    if (assetIds.length > 0) {
      await tx.learningMediaUse.createMany({
        data: assetIds.map((assetId) => ({ assetId, topicVersionId: topicVersion.id })),
      });
    }
    return { versionId: topicVersion.id, versionNumber };
  }

  private async detachRemovedExercises(
    tx: Prisma.TransactionClient,
    topicId: string,
    topic: TopicAccessWithDraft,
    publishedExercises: { testId: string; testVersionId: string; position: number }[],
  ): Promise<void> {
    if (topic.currentVersionId === null) return;
    const previousExercises = await tx.learningTopicVersionExercise.findMany({
      where: { topicVersionId: topic.currentVersionId },
      select: { testId: true },
    });
    const currentIds = new Set(publishedExercises.map((exercise) => exercise.testId));
    const detachedIds = previousExercises
      .map((exercise) => exercise.testId)
      .filter((testId) => !currentIds.has(testId));
    if (detachedIds.length === 0) return;
    await tx.learningTest.updateMany({
      where: { id: { in: detachedIds }, topicId },
      data: {
        topicId: null,
        visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
        accessRevision: { increment: 1 },
        updatedAt: new Date(),
      },
    });
  }

  private async lockLineageRoots(tx: Prisma.TransactionClient, rootIds: readonly string[]) {
    if (rootIds.length === 0) return;
    await tx.$queryRaw`
      SELECT "id"
      FROM "learning_test_lineage"
      WHERE "id" IN (${Prisma.join(rootIds)})
      ORDER BY "id"
      FOR UPDATE
    `;
  }

  private async lockTopic(tx: Prisma.TransactionClient, topicId: string) {
    await tx.$queryRaw`
      SELECT "id"
      FROM "learning_topics"
      WHERE "id" = ${topicId}
      FOR UPDATE
    `;
  }

  private async lockTests(tx: Prisma.TransactionClient, testIds: readonly string[]) {
    if (testIds.length === 0) return;
    await tx.$queryRaw`
      SELECT "id"
      FROM "learning_tests"
      WHERE "id" IN (${Prisma.join([...testIds].sort(compareIds))})
      ORDER BY "id"
      FOR UPDATE
    `;
  }

  private parseStoredTopicDraft(input: {
    schemaVersion: number;
    title: string;
    description: string;
    englishLevel: string | null;
    materials: Prisma.JsonValue;
  }) {
    try {
      return parseLearningTopicDraft(input);
    } catch (error: unknown) {
      if (error instanceof BadRequestException) {
        throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_DRAFT);
      }
      throw error;
    }
  }

  private parseReceipt(input: unknown): PublishedLearningTopic {
    const parsed = publicationOutcomeSchema.safeParse(input);
    if (!parsed.success) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
    }
    return parsed.data;
  }
}

function hasOwnedActiveDraft<T extends TopicAccessSnapshot>(
  topic: T | null,
  actorUserId: string,
): topic is T & { draft: NonNullable<T['draft']> } {
  return isActiveTopicOwnedBy(topic, actorUserId) && topic.draft !== null;
}

function isActiveTopicExerciseOf(
  test: TopicAccessWithDraft['draft']['exercises'][number]['test'],
  input: PublishLearningTopicInput,
): boolean {
  const isOwnedActive = test.ownerUserId === input.actorUserId && test.deletedAt === null;
  return isOwnedActive && test.topicId === input.topicId;
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function compareIds(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
