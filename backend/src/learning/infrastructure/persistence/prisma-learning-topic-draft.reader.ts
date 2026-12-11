import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { ForbiddenException, NotFoundException } from '@common/exceptions/domain.exception';
import type { LearningTopicDraftView } from '../../application/dto/learning-topic-draft-view';
import type { LearningTopicDraftReaderPort } from '../../application/ports/learning-topic-draft-reader.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { isActiveTopicOwnedBy } from './learning-topic-ownership';
import { toLearningTopicDraftContentFromPersistence } from './mappers/learning-topic-draft.persistence-mapper';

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
          select: { ownerUserId: true, deletedAt: true, accessRevision: true },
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

        return {
          topicId: input.topicId,
          revision: draft.revision,
          accessRevision: topic.accessRevision,
          content,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
