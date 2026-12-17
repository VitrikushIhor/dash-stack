import { Injectable } from '@nestjs/common';
import type { LearningTestDraftReaderPort } from '../../../application/ports/authoring/learning-test-draft-reader.port';
import { PrismaService } from 'nestjs-prisma';
import type { LearningTestDraftView } from '../../../application/dto/authoring/learning-test-draft-view';
import { Prisma } from '@prisma/client';
import { ForbiddenException, NotFoundException } from '@common/exceptions/domain.exception';
import { isReviewableVisibility } from '../../../domain/moderation/learning-moderation-review.policy';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { toLearningTestDraftContentFromPersistence } from '../mappers/learning-test-content.persistence-mapper';

@Injectable()
export class PrismaLearningTestDraftReader implements LearningTestDraftReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async getOwnedDraft(input: {
    testId: string;
    actorUserId: string;
  }): Promise<LearningTestDraftView> {
    return this.prisma.$transaction(
      async (tx) => {
        const test = await tx.learningTest.findUnique({
          where: { id: input.testId },
          select: {
            ownerUserId: true,
            accessRevision: true,
            deletedAt: true,
            lineageId: true,
            topicId: true,
            visibility: true,
          },
        });

        if (test === null || test.deletedAt !== null || test.ownerUserId !== input.actorUserId) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
        }

        const restriction = await tx.learningTestRestriction.findFirst({
          where: {
            lineageId: test.lineageId,
            liftedAt: null,
          },
          select: { caseId: true },
        });

        if (restriction !== null) {
          throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
        }

        if (test.topicId !== null) {
          const topic = await tx.learningTopic.findUnique({
            where: { id: test.topicId },
            select: {
              ownerUserId: true,
              deletedAt: true,
            },
          });

          if (
            topic === null ||
            topic.deletedAt !== null ||
            topic.ownerUserId !== input.actorUserId
          ) {
            throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
          }

          const topicRestriction = await tx.learningTopicRestriction.findFirst({
            where: {
              topicId: test.topicId,
              liftedAt: null,
            },
            select: { caseId: true },
          });

          if (topicRestriction !== null) {
            throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
          }
        }

        const draft = await tx.learningTestDraft.findUnique({
          where: { testId: input.testId },
          select: {
            testId: true,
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
        });

        if (draft === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
        }

        const content = toLearningTestDraftContentFromPersistence({
          schemaVersion: draft.schemaVersion,
          title: draft.title,
          description: draft.description,
          groups: draft.groups,
        });
        return {
          testId: draft.testId,
          revision: draft.revision,
          accessRevision: test.accessRevision,
          visibility: isReviewableVisibility(test.visibility) ? test.visibility : null,
          topicId: test.topicId,
          content,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    );
  }
}
