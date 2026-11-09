import { Injectable } from '@nestjs/common';
import type { LearningTestDraftReaderPort } from '../../application/ports/learning-test-draft-reader.port';
import { PrismaService } from 'nestjs-prisma';
import type { LearningTestDraftView } from '../../application/dto/learning-test-draft-view';
import { Prisma } from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

import { z } from 'zod';
import { parseLearningTestDraft } from '../../application/validation/learning-test-draft.schema';

const configurationSchema = z.object({ options: z.array(z.unknown()) }).strict();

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
            deletedAt: true,
            lineageId: true,
            topicId: true,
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

        try {
          const content = parseLearningTestDraft({
            schemaVersion: draft.schemaVersion,
            title: draft.title,
            description: draft.description,
            groups: draft.groups.map((group) => ({
              groupId: group.groupKey,
              title: group.title,
              instruction: group.instruction,
              material: group.material,
              questions: group.questions.map((question) => {
                const configuration = configurationSchema.safeParse(question.configuration);
                if (!configuration.success) {
                  throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_DRAFT);
                }
                return {
                  questionId: question.questionKey,
                  kind: question.kind,
                  prompt: question.prompt,
                  options: configuration.data.options,
                  solution: question.solution,
                  explanation: question.explanation,
                };
              }),
            })),
          });
          return { testId: draft.testId, revision: draft.revision, content };
        } catch (error: unknown) {
          if (error instanceof BadRequestException) {
            throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TEST_DRAFT);
          }
          throw error;
        }
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      },
    );
  }
}
