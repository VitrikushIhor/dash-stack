import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import { InternalErrorException, NotFoundException } from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { EMPTY_LEARNING_DOCUMENT } from '../../domain/documents/empty-learning-document';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_TOPIC_DRAFT_SCHEMA_VERSION } from '../../domain/topics/learning-topic-schema-version';
import type {
  CreatedLearningTopic,
  CreateLearningTopicInput,
  LearningTopicCreationRepositoryPort,
} from '../../application/ports/learning-topic-creation.repository.port';

@Injectable()
export class PrismaLearningTopicCreationRepository implements LearningTopicCreationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async createOwnedTopic(input: CreateLearningTopicInput): Promise<CreatedLearningTopic> {
    return this.prisma.$transaction(async (tx) => {
      const author = await tx.user.findUnique({
        where: { id: input.actorUserId },
        select: { id: true },
      });
      if (author === null) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_AUTHOR_NOT_FOUND);
      }

      const topic = await tx.learningTopic.create({
        data: {
          ownerUserId: author.id,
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
    });
  }
}
