import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import type {
  CopiedLearningTestToTopic,
  LearningTopicExerciseCopyRepositoryPort,
} from '../../application/ports/learning-topic-exercise-copy.repository.port';
import type { CopyLearningTestToTopicCommand } from '../../application/commands/copy-learning-test-to-topic.command';
import type { CopyPublishedTopicExerciseToTopicCommand } from '../../application/commands/copy-published-topic-exercise-to-topic.command';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_TEST_COPY_SNAPSHOT } from '../../domain/enums/learning-test-copy-snapshot';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { toLearningTestDraftContentFromPersistence } from './mappers/learning-test-content.persistence-mapper';
import { createLearningPrincipalKey } from '../security/learning-opening-identity';
import { cloneLearningTestDraftContent } from '../../domain/tests/clone-learning-test-draft-content';
import { canAppendLearningTopicExercise } from '../../domain/topics/learning-topic-exercise-capacity';
import { orderIdsForLocking } from './learning-lock-order';
import { recoverOperationReceiptConflict } from './operation-receipt-conflict-recovery';

const OPERATION_NAME = 'COPY_TEST_TO_TOPIC';
const TOPIC_EXERCISE_OPERATION_NAME = 'COPY_TOPIC_EXERCISE_TO_TOPIC';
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
    const receiptKey = {
      principalKey: createLearningPrincipalKey('USER', input.actorUserId),
      operationName: OPERATION_NAME,
      operationId: input.operationId,
    };
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify({
          topicId: input.topicId,
          sourceTestId: input.sourceTestId,
          sourceSnapshot: input.sourceSnapshot,
          expectedSourceRevision: input.expectedSourceRevision,
          expectedTopicRevision: input.expectedTopicRevision,
        }),
      )
      .digest('hex');

    try {
      return await this.prisma.$transaction((tx) =>
        this.copyWithinTransaction(tx, input, receiptKey, payloadHash),
      );
    } catch (error: unknown) {
      return recoverOperationReceiptConflict(error, {
        payloadHash,
        readReceipt: () =>
          this.prisma.learningReceipt.findUnique({
            where: { principalKey_operationName_operationId: receiptKey },
            select: { payloadHash: true, expiresAt: true, outcome: true },
          }),
        parseOutcome: (outcome) => this.parseReceipt(outcome),
      });
    }
  }

  async copyPublishedTopicExerciseIntoOwnedTopic(
    input: CopyPublishedTopicExerciseToTopicCommand,
  ): Promise<CopiedLearningTestToTopic> {
    const receiptKey = {
      principalKey: createLearningPrincipalKey('USER', input.actorUserId),
      operationName: TOPIC_EXERCISE_OPERATION_NAME,
      operationId: input.operationId,
    };
    const payloadHash = createHash('sha256')
      .update(
        JSON.stringify({
          destinationTopicId: input.destinationTopicId,
          sourceTopicId: input.sourceTopicId,
          sourceTopicVersion: input.sourceTopicVersion,
          sourceTestId: input.sourceTestId,
          expectedDestinationRevision: input.expectedDestinationRevision,
        }),
      )
      .digest('hex');

    try {
      return await this.prisma.$transaction((tx) =>
        this.copyPublishedTopicExerciseWithinTransaction(tx, input, receiptKey, payloadHash),
      );
    } catch (error: unknown) {
      return recoverOperationReceiptConflict(error, {
        payloadHash,
        readReceipt: () =>
          this.prisma.learningReceipt.findUnique({
            where: { principalKey_operationName_operationId: receiptKey },
            select: { payloadHash: true, expiresAt: true, outcome: true },
          }),
        parseOutcome: (outcome) => this.parseReceipt(outcome),
      });
    }
  }

  private async copyPublishedTopicExerciseWithinTransaction(
    tx: Prisma.TransactionClient,
    input: CopyPublishedTopicExerciseToTopicCommand,
    receiptKey: { principalKey: string; operationName: string; operationId: string },
    payloadHash: string,
  ): Promise<CopiedLearningTestToTopic> {
    const { selectedTopicVersion, selectedExercise } = await this.findSelectedExercise(tx, input);

    await tx.$queryRaw`
      SELECT "id"
      FROM "learning_test_lineage"
      WHERE "id" = ${selectedExercise.testVersion.test.lineage.rootId}
      FOR UPDATE
    `;
    const topicIds = orderIdsForLocking([input.sourceTopicId, input.destinationTopicId]);
    for (const topicId of topicIds) {
      await tx.$queryRaw`
        SELECT "id"
        FROM "learning_topics"
        WHERE "id" = ${topicId}
        FOR UPDATE
      `;
    }

    const [sourceTopic, destinationTopic] = await Promise.all([
      tx.learningTopic.findUnique({
        where: { id: input.sourceTopicId },
        select: {
          ownerUserId: true,
          visibility: true,
          currentVersionId: true,
          publishedAt: true,
          deletedAt: true,
        },
      }),
      tx.learningTopic.findUnique({
        where: { id: input.destinationTopicId },
        select: {
          ownerUserId: true,
          deletedAt: true,
          draft: { select: { revision: true } },
        },
      }),
    ]);
    this.assertTopicCopyAccess(sourceTopic, destinationTopic, input.actorUserId);

    const [sourceRestriction, destinationRestriction, exercise] = await Promise.all([
      tx.learningTopicRestriction.findFirst({
        where: { topicId: input.sourceTopicId, liftedAt: null },
        select: { caseId: true },
      }),
      tx.learningTopicRestriction.findFirst({
        where: { topicId: input.destinationTopicId, liftedAt: null },
        select: { caseId: true },
      }),
      tx.learningTopicVersionExercise.findUnique({
        where: {
          topicVersionId_testId: {
            topicVersionId: selectedTopicVersion.id,
            testId: input.sourceTestId,
          },
        },
        select: {
          testId: true,
          testVersion: {
            select: {
              testId: true,
              ...learningTestCopyContentSelect,
              mediaUses: { select: { assetId: true } },
              test: {
                select: {
                  deletedAt: true,
                  lineageId: true,
                  lineage: { select: { rootId: true } },
                },
              },
            },
          },
        },
      }),
    ]);
    if (sourceRestriction !== null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    if (destinationRestriction !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
    }
    if (
      exercise === null ||
      exercise.testVersion.testId !== input.sourceTestId ||
      exercise.testVersion.test.deletedAt !== null
    ) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    const testRestriction = await tx.learningTestRestriction.findFirst({
      where: { lineageId: exercise.testVersion.test.lineageId, liftedAt: null },
      select: { caseId: true },
    });
    if (testRestriction !== null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);

    const receipt = await tx.learningReceipt.findUnique({
      where: { principalKey_operationName_operationId: receiptKey },
      select: { payloadHash: true, expiresAt: true, outcome: true },
    });
    if (receipt !== null) {
      if (receipt.payloadHash !== payloadHash) {
        throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
      }
      if (receipt.expiresAt.getTime() <= Date.now()) {
        throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
      }
      return this.parseReceipt(receipt.outcome);
    }

    if (sourceTopic.currentVersionId !== selectedTopicVersion.id) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_SOURCE_VERSION_CONFLICT);
    }
    if (destinationTopic.draft.revision !== input.expectedDestinationRevision) {
      throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_REVISION_CONFLICT);
    }

    const sourceDraftContent = toLearningTestDraftContentFromPersistence({
      schemaVersion: exercise.testVersion.schemaVersion,
      title: exercise.testVersion.title,
      description: exercise.testVersion.description,
      groups: exercise.testVersion.groups,
    });
    const copyContent = cloneLearningTestDraftContent(sourceDraftContent, randomUUID);
    const savedTopic = await this.appendCopiedExercise(
      tx,
      { actorUserId: input.actorUserId, topicId: input.destinationTopicId },
      {
        lineageId: exercise.testVersion.test.lineageId,
        lineage: { rootId: exercise.testVersion.test.lineage.rootId },
      },
      copyContent,
    );
    if (exercise.testVersion.mediaUses.length > 0) {
      await tx.learningMediaUse.createMany({
        data: exercise.testVersion.mediaUses.map(({ assetId }) => ({
          assetId,
          testDraftId: savedTopic.copyId,
        })),
      });
    }
    const result = {
      topicId: input.destinationTopicId,
      testId: savedTopic.copyId,
      revision: savedTopic.revision,
    };
    const createdAt = new Date();
    await tx.learningReceipt.create({
      data: {
        ...receiptKey,
        payloadHash,
        outcome: result,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
      },
    });
    return result;
  }

  private async findSelectedExercise(
    tx: Prisma.TransactionClient,
    input: CopyPublishedTopicExerciseToTopicCommand,
  ) {
    const selectedTopicVersion = await tx.learningTopicVersion.findUnique({
      where: {
        topicId_versionNumber: {
          topicId: input.sourceTopicId,
          versionNumber: input.sourceTopicVersion,
        },
      },
      select: { id: true },
    });
    if (selectedTopicVersion === null) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    const selectedExercise = await tx.learningTopicVersionExercise.findUnique({
      where: {
        topicVersionId_testId: {
          topicVersionId: selectedTopicVersion.id,
          testId: input.sourceTestId,
        },
      },
      select: {
        testId: true,
        testVersionId: true,
        testVersion: {
          select: {
            testId: true,
            test: {
              select: {
                lineageId: true,
                lineage: { select: { rootId: true } },
              },
            },
          },
        },
      },
    });
    if (selectedExercise === null || selectedExercise.testVersion.testId !== input.sourceTestId) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    return { selectedTopicVersion, selectedExercise };
  }

  private assertTopicCopyAccess(
    sourceTopic: {
      deletedAt: Date | null;
      publishedAt: Date | null;
      currentVersionId: string | null;
      visibility: string;
    } | null,
    destinationTopic: {
      deletedAt: Date | null;
      ownerUserId: string | null;
      draft: { revision: number } | null;
    } | null,
    actorUserId: string,
  ): void {
    if (
      sourceTopic === null ||
      sourceTopic.deletedAt !== null ||
      sourceTopic.publishedAt === null ||
      sourceTopic.currentVersionId === null ||
      sourceTopic.visibility !== LEARNING_TEST_VISIBILITY.PUBLIC
    ) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
    if (
      destinationTopic === null ||
      destinationTopic.deletedAt !== null ||
      destinationTopic.ownerUserId !== actorUserId ||
      destinationTopic.draft === null
    ) {
      throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
    }
  }

  private async copyWithinTransaction(
    tx: Prisma.TransactionClient,
    input: CopyLearningTestToTopicCommand,
    receiptKey: {
      principalKey: string;
      operationName: string;
      operationId: string;
    },
    payloadHash: string,
  ): Promise<CopiedLearningTestToTopic> {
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

    const receipt = await tx.learningReceipt.findUnique({
      where: { principalKey_operationName_operationId: receiptKey },
      select: { payloadHash: true, expiresAt: true, outcome: true },
    });
    if (receipt !== null) {
      if (receipt.payloadHash !== payloadHash) {
        throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
      }
      if (receipt.expiresAt.getTime() <= Date.now()) {
        throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
      }
      return this.parseReceipt(receipt.outcome);
    }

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

    const result = {
      topicId: input.topicId,
      testId: savedTopic.copyId,
      revision: savedTopic.revision,
    };
    const receiptCreatedAt = new Date();
    await tx.learningReceipt.create({
      data: {
        ...receiptKey,
        payloadHash,
        outcome: result,
        createdAt: receiptCreatedAt,
        expiresAt: new Date(receiptCreatedAt.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
      },
    });
    return result;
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
    if (
      topic === null ||
      topic.deletedAt !== null ||
      topic.ownerUserId !== input.actorUserId ||
      topic.draft === null
    ) {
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
    if (
      !isOwner &&
      (source.visibility !== LEARNING_TEST_VISIBILITY.PUBLIC ||
        input.sourceSnapshot !== LEARNING_TEST_COPY_SNAPSHOT.PUBLISHED)
    ) {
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
    input: Pick<CopyLearningTestToTopicCommand, 'actorUserId' | 'topicId'>,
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
    const position = (lastExercise?.position ?? -1) + 1;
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
                    configuration:
                      question.kind === 'SINGLE_CHOICE'
                        ? {
                            options: question.options.map((option) => ({
                              optionId: option.optionId,
                              label: option.label,
                            })),
                          }
                        : question.configuration,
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

  private parseReceipt(input: unknown): CopiedLearningTestToTopic {
    const parsed = copyReceiptOutcomeSchema.safeParse(input);
    if (!parsed.success) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
    }
    return parsed.data;
  }
}
