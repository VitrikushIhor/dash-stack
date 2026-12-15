import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import { PrismaService } from 'nestjs-prisma';
import type { OpenLearningTopicInput } from '../../../application/commands/player/open-learning-topic.command';
import type { OpenedLearningTopic } from '../../../application/dto/player/opened-learning-topic';
import type { LearningTopicOpeningRepositoryPort } from '../../../application/ports/player/learning-topic-opening.repository.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import {
  canOpenLearningTopic,
  isLearningTopicAuthor,
  shouldCountLearningTopicOpening,
} from '../../../domain/policies/learning-topic-opening.policy';
import { parseLearningTopicOpeningReceiptOutcome } from '../mappers/learning-receipt.persistence-mapper';
import { toOpenedLearningTopicFromPersistence } from '../mappers/learning-topic-opening.persistence-mapper';
import {
  readLearningAuthoringReceipt,
  writeLearningAuthoringReceipt,
} from '../learning-authoring-receipt';
import { learningTopicOpeningVersionSelect } from '../queries/learning-topic-opening.select';
import { ensureActiveLearningPrincipal } from '../learning-active-principal';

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
    return this.prisma.$transaction((tx) => this.openWithinTransaction(tx, input), {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  }

  private async openWithinTransaction(
    tx: Prisma.TransactionClient,
    input: OpenLearningTopicInput,
  ): Promise<OpenedLearningTopic> {
    await ensureActiveLearningPrincipal(
      tx,
      input.claims,
      LEARNING_ERRORS.LEARNING_TOPIC_NOT_OPENABLE,
    );
    const topic = await this.lockOpenableTopic(tx, input);
    const isAuthor = isLearningTopicAuthor(topic, input.actorUserId);
    const receipt = await readLearningAuthoringReceipt(tx, input.claims);
    if (receipt !== null) {
      const { topicVersionId } = parseLearningTopicOpeningReceiptOutcome(receipt);
      const version = await this.findVersion(tx, input.topicId, topicVersionId);
      if (version === null) {
        throw new UnauthorizedException(LEARNING_ERRORS.INVALID_STORED_LEARNING_RECEIPT);
      }
      return toOpenedLearningTopicFromPersistence(input.topicId, version, isAuthor);
    }
    if (input.claims.admissionDeadline <= Date.now()) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }

    const version = await this.findVersion(tx, input.topicId, topic.currentVersionId);
    if (version === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_OPENABLE);
    }
    await writeLearningAuthoringReceipt(tx, input.claims, { topicVersionId: version.id });
    const countsAsOpening = shouldCountLearningTopicOpening({
      isAuthorPreview: isAuthor,
      excludeFromViewCount: input.excludeFromViewCount,
    });
    if (countsAsOpening) await this.countOpening(tx, input.topicId);
    return toOpenedLearningTopicFromPersistence(input.topicId, version, isAuthor);
  }

  private async lockOpenableTopic(tx: Prisma.TransactionClient, input: OpenLearningTopicInput) {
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
    return topic;
  }

  private findVersion(tx: Prisma.TransactionClient, topicId: string, versionId: string | null) {
    if (versionId === null) return Promise.resolve(null);
    return tx.learningTopicVersion.findFirst({
      where: { id: versionId, topicId },
      select: learningTopicOpeningVersionSelect,
    });
  }

  private async countOpening(tx: Prisma.TransactionClient, topicId: string): Promise<void> {
    await tx.$executeRaw`
      UPDATE "learning_topics"
      SET "page_open_count" = "page_open_count" + 1
      WHERE "id" = ${topicId}
    `;
  }
}
