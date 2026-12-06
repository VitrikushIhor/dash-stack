import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import { PrismaService } from 'nestjs-prisma';
import type { OpenLearningTopicInput } from '../../application/commands/open-learning-topic.command';
import type { OpenedLearningTopic } from '../../application/dto/opened-learning-topic';
import type { LearningTopicOpeningRepositoryPort } from '../../application/ports/learning-topic-opening.repository.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  canOpenLearningTopic,
  shouldCountLearningTopicOpening,
} from '../../domain/policies/learning-topic-opening.policy';
import { parseLearningTopicOpeningReceiptOutcome } from './mappers/learning-receipt.persistence-mapper';
import { toOpenedLearningTopicFromPersistence } from './mappers/learning-topic-opening.persistence-mapper';
import {
  readLearningAuthoringReceipt,
  writeLearningAuthoringReceipt,
} from './learning-authoring-receipt';
import { learningTopicOpeningVersionSelect } from './queries/learning-topic-opening.select';

const topicAccessSelect = {
  ownerUserId: true,
  visibility: true,
  deletedAt: true,
  publishedAt: true,
  currentVersionId: true,
  restrictions: {
    where: { liftedAt: null },
    select: { caseId: true },
    take: 1,
  },
} satisfies Prisma.LearningTopicSelect;

@Injectable()
export class PrismaLearningTopicOpeningRepository implements LearningTopicOpeningRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async openPublishedTopic(input: OpenLearningTopicInput): Promise<OpenedLearningTopic> {
    const { claims } = input;
    const now = new Date();
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT "id"
          FROM "learning_topics"
          WHERE "id" = ${input.topicId}
          FOR UPDATE
        `;
        const topic = await tx.learningTopic.findUnique({
          where: { id: input.topicId },
          select: topicAccessSelect,
        });
        if (topic === null || !canOpenLearningTopic(topic, input.actorUserId)) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_OPENABLE);
        }
        if (topic.restrictions.length > 0) {
          throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
        }

        const receipt = await readLearningAuthoringReceipt(tx, claims);
        if (receipt !== null) {
          const outcome = parseLearningTopicOpeningReceiptOutcome(receipt);
          const version = await tx.learningTopicVersion.findFirst({
            where: { id: outcome.topicVersionId, topicId: input.topicId },
            select: learningTopicOpeningVersionSelect,
          });
          if (version === null) {
            throw new UnauthorizedException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
          }
          return toOpenedLearningTopicFromPersistence(input.topicId, version);
        }
        if (claims.admissionDeadline <= now.getTime()) {
          throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
        }

        const version = await tx.learningTopicVersion.findFirst({
          where: { id: topic.currentVersionId, topicId: input.topicId },
          select: learningTopicOpeningVersionSelect,
        });
        if (version === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_OPENABLE);
        }

        const outcome = { topicVersionId: version.id };
        await writeLearningAuthoringReceipt(tx, claims, outcome);
        if (
          shouldCountLearningTopicOpening({
            isAuthorPreview:
              input.actorUserId !== undefined && input.actorUserId === topic.ownerUserId,
            excludeFromViewCount: input.excludeFromViewCount,
          })
        ) {
          await tx.$executeRaw`
            UPDATE "learning_topics"
            SET "page_open_count" = "page_open_count" + 1
            WHERE "id" = ${input.topicId}
          `;
        }
        return toOpenedLearningTopicFromPersistence(input.topicId, version);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
