import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import type {
  ChangedLearningTopicVisibility,
  ChangeLearningTopicVisibilityInput,
  LearningTopicVisibilityRepositoryPort,
} from '../../../application/ports/authoring/learning-topic-visibility.repository.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  readLearningAuthoringReceipt,
  writeLearningAuthoringReceipt,
} from '../learning-authoring-receipt';
import { parseLearningTopicVisibilityReceiptOutcome } from '../mappers/learning-receipt.persistence-mapper';

const ACCESS_REVISION_STEP = 1;

type VisibilityTopicRow = {
  readonly ownerUserId: string;
  readonly deletedAt: Date | null;
};

function isActiveTopicOwnedBy<T extends VisibilityTopicRow>(
  topic: T | null,
  actorUserId: string,
): topic is T {
  if (topic === null || topic.deletedAt !== null) return false;
  return topic.ownerUserId === actorUserId;
}

@Injectable()
export class PrismaLearningTopicVisibilityRepository implements LearningTopicVisibilityRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async changeOwnedTopicVisibility(
    input: ChangeLearningTopicVisibilityInput,
  ): Promise<ChangedLearningTopicVisibility> {
    return this.prisma.$transaction(async (tx) => {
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
          accessRevision: true,
          visibility: true,
          restrictions: {
            where: { liftedAt: null },
            select: { caseId: true },
            take: 1,
          },
        },
      });
      if (!isActiveTopicOwnedBy(topic, input.actorUserId)) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
      }
      if (topic.restrictions.length > 0) {
        throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
      }

      const receipt = await readLearningAuthoringReceipt(tx, input.claims);
      if (receipt !== null) return parseLearningTopicVisibilityReceiptOutcome(receipt);
      if (topic.accessRevision !== input.expectedAccessRevision) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TOPIC_ACCESS_REVISION_CONFLICT);
      }

      const outcome =
        topic.visibility === input.visibility
          ? {
              topicId: input.topicId,
              visibility: input.visibility,
              accessRevision: topic.accessRevision,
            }
          : await this.updateVisibility(tx, input);

      await writeLearningAuthoringReceipt(tx, input.claims, outcome);
      return outcome;
    });
  }

  private async updateVisibility(
    tx: Prisma.TransactionClient,
    input: ChangeLearningTopicVisibilityInput,
  ): Promise<ChangedLearningTopicVisibility> {
    const updated = await tx.learningTopic.update({
      where: { id: input.topicId },
      data: {
        visibility: input.visibility,
        accessRevision: { increment: ACCESS_REVISION_STEP },
      },
      select: { id: true, accessRevision: true },
    });
    return {
      topicId: updated.id,
      visibility: input.visibility,
      accessRevision: updated.accessRevision,
    };
  }
}
