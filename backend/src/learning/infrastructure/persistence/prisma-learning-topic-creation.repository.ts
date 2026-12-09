import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  InternalErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_OPERATION_RECEIPT_LIFETIME_MS } from '../../domain/policies/learning-test-opening.policy';
import { createLearningPrincipalKey } from '../security/learning-opening-identity';
import type {
  CreatedLearningTopic,
  CreateLearningTopicInput,
  LearningTopicCreationRepositoryPort,
} from '../../application/ports/learning-topic-creation.repository.port';

const OPERATION_NAME = 'CREATE_TOPIC';
const creationReceiptOutcomeSchema = z
  .object({ topicId: z.string().min(1), revision: z.number().int().nonnegative() })
  .strict();

@Injectable()
export class PrismaLearningTopicCreationRepository implements LearningTopicCreationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async createOwnedTopic(input: CreateLearningTopicInput): Promise<CreatedLearningTopic> {
    if (input.operationId === undefined) {
      return this.prisma.$transaction((tx) => this.createTopic(tx, input.actorUserId));
    }
    const operationId = input.operationId;
    const receiptKey = {
      principalKey: createLearningPrincipalKey('USER', input.actorUserId),
      operationName: OPERATION_NAME,
      operationId,
    };
    const payloadHash = createHash('sha256')
      .update(JSON.stringify({ actorUserId: input.actorUserId }))
      .digest('hex');

    try {
      return await this.prisma.$transaction(async (tx) => {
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

        const result = await this.createTopic(tx, input.actorUserId);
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
      });
    } catch (error: unknown) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        throw error;
      }
      const receipt = await this.prisma.learningReceipt.findUnique({
        where: { principalKey_operationName_operationId: receiptKey },
        select: { payloadHash: true, expiresAt: true, outcome: true },
      });
      if (receipt === null) throw error;
      if (receipt.payloadHash !== payloadHash) {
        throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
      }
      if (receipt.expiresAt.getTime() <= Date.now()) {
        throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
      }
      return this.parseReceipt(receipt.outcome);
    }
  }

  private async createTopic(
    tx: Prisma.TransactionClient,
    actorUserId: string,
  ): Promise<CreatedLearningTopic> {
    const authors = await tx.$queryRaw<Array<{ readonly id: string }>>`
      SELECT "id" FROM "User"
      WHERE "id" = ${actorUserId} AND "deleted_at" IS NULL
      FOR UPDATE
    `;
    const author = authors[0];
    if (author === undefined) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_AUTHOR_NOT_FOUND);
    }

    const topic = await tx.learningTopic.create({
      data: {
        ownerUserId: author.id,
        visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
        draft: {
          create: {
            title: '',
            description: '',
            schemaVersion: 1,
            materials: { schemaVersion: 1, type: 'doc', content: [] },
          },
        },
      },
      select: {
        id: true,
        draft: { select: { revision: true } },
      },
    });

    if (topic.draft === null) {
      throw new Error('Created learning topic is missing its initial draft');
    }
    return { topicId: topic.id, revision: topic.draft.revision };
  }

  private parseReceipt(value: Prisma.JsonValue): CreatedLearningTopic {
    const parsed = creationReceiptOutcomeSchema.safeParse(value);
    if (!parsed.success) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
    }
    return parsed.data;
  }
}
