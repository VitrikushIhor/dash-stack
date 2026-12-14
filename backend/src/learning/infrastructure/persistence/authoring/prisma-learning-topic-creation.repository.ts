import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { z } from 'zod';
import { InternalErrorException, NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { EMPTY_LEARNING_DOCUMENT } from '../../../domain/documents/empty-learning-document';
import { LEARNING_TEST_VISIBILITY } from '../../../domain/enums/learning-test-visibility';
import { LEARNING_TOPIC_DRAFT_SCHEMA_VERSION } from '../../../domain/topics/learning-topic-schema-version';
import type {
  CreatedLearningTopic,
  CreateLearningTopicInput,
  LearningTopicCreationRepositoryPort,
} from '../../../application/ports/authoring/learning-topic-creation.repository.port';
import {
  recordUserOperation,
  replayUserOperation,
  runIdempotentUserOperation,
  userOperation,
} from '../learning-user-operation-receipt';
import { lockActiveUser } from '@common/persistence/lock-active-user';

const OPERATION_NAME = 'CREATE_TOPIC';

const creationReceiptOutcomeSchema = z
  .object({ topicId: z.string().min(1), revision: z.number().int().nonnegative() })
  .strict();

@Injectable()
export class PrismaLearningTopicCreationRepository implements LearningTopicCreationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  // Internal callers (fixtures, tests) may omit the operation id and skip replay.
  createOwnedTopic(input: CreateLearningTopicInput): Promise<CreatedLearningTopic> {
    if (input.operationId === undefined) {
      return this.prisma.$transaction((tx) => this.createTopic(tx, input.actorUserId));
    }
    const operation = userOperation({
      actorUserId: input.actorUserId,
      operationName: OPERATION_NAME,
      operationId: input.operationId,
      payload: { actorUserId: input.actorUserId },
      outcomeSchema: creationReceiptOutcomeSchema,
    });
    return runIdempotentUserOperation(this.prisma, operation, async (tx) => {
      const replayed = await replayUserOperation(tx, operation);
      if (replayed !== null) return replayed;
      const created = await this.createTopic(tx, input.actorUserId);
      return recordUserOperation(tx, operation, created);
    });
  }

  private async createTopic(
    tx: Prisma.TransactionClient,
    actorUserId: string,
  ): Promise<CreatedLearningTopic> {
    if (!(await lockActiveUser(tx, actorUserId))) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_AUTHOR_NOT_FOUND);
    }

    const topic = await tx.learningTopic.create({
      data: {
        ownerUserId: actorUserId,
        visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
        draft: {
          create: {
            schemaVersion: LEARNING_TOPIC_DRAFT_SCHEMA_VERSION,
            materials: EMPTY_LEARNING_DOCUMENT,
          },
        },
      },
      select: {
        id: true,
        draft: { select: { revision: true } },
      },
    });

    if (topic.draft === null) {
      throw new InternalErrorException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_CREATED);
    }
    return { topicId: topic.id, revision: topic.draft.revision };
  }
}
