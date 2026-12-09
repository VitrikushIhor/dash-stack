import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import type {
  LearningTestPublicationRepositoryPort,
  PublishLearningTestInput,
  PublishedLearningTest,
} from '../../application/ports/learning-test-publication.repository.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { publishLearningTestContent } from '../../domain/tests/publish-learning-test-content';
import {
  readLearningAuthoringReceipt,
  writeLearningAuthoringReceipt,
} from './learning-authoring-receipt';
import { parseLearningPublicationReceiptOutcome } from './mappers/learning-receipt.persistence-mapper';
import { toLearningTestDraftContentFromPersistence } from './mappers/learning-test-content.persistence-mapper';
import { createLearningTestVersion } from './create-learning-test-version';

@Injectable()
export class PrismaLearningTestPublicationRepository implements LearningTestPublicationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async publishOwnedTest(input: PublishLearningTestInput): Promise<PublishedLearningTest> {
    return this.prisma.$transaction(async (tx) => {
      const users = await tx.$queryRaw<Array<{ readonly id: string }>>`
        SELECT "id" FROM "User"
        WHERE "id" = ${input.actorUserId} AND "deleted_at" IS NULL
        FOR UPDATE
      `;
      if (users.length === 0) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      const reference = await tx.learningTest.findUnique({
        where: { id: input.testId },
        select: { topicId: true, lineage: { select: { rootId: true } } },
      });

      if (reference === null) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      await tx.$queryRaw`
        SELECT "id"
        FROM "learning_test_lineage"
        WHERE "id" = ${reference.lineage.rootId}
        FOR UPDATE
      `;

      if (reference.topicId !== null) {
        await tx.$queryRaw`
          SELECT "id"
          FROM "learning_topics"
          WHERE "id" = ${reference.topicId}
          FOR UPDATE
        `;
      }

      await tx.$queryRaw`
        SELECT "id"
        FROM "learning_tests"
        WHERE "id" = ${input.testId}
        FOR UPDATE
      `;

      const test = await tx.learningTest.findUnique({
        where: { id: input.testId },
        select: {
          ownerUserId: true,
          deletedAt: true,
          topicId: true,
          lineageId: true,
          publishedAt: true,
          lineage: { select: { rootId: true } },
          draft: {
            select: {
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
          },
        },
      });

      if (test === null || test.deletedAt !== null || test.ownerUserId !== input.actorUserId) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      if (test.topicId !== reference.topicId || test.lineage.rootId !== reference.lineage.rootId) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
      }

      if (test.topicId !== null) {
        throw new NotFoundException(LEARNING_ERRORS.TEST_MUST_BE_PUBLISHED_IN_TOPIC);
      }

      if (test.draft === null) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      const restriction = await tx.learningTestRestriction.findFirst({
        where: { lineageId: test.lineageId, liftedAt: null },
        select: { caseId: true },
      });
      if (restriction !== null) {
        throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
      }

      const receipt = await readLearningAuthoringReceipt(tx, input.claims);
      if (receipt !== null) return parseLearningPublicationReceiptOutcome(receipt);

      if (test.draft.revision !== input.expectedRevision) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_REVISION_CONFLICT);
      }

      const draftContent = toLearningTestDraftContentFromPersistence({
        schemaVersion: test.draft.schemaVersion,
        title: test.draft.title,
        description: test.draft.description,
        groups: test.draft.groups,
      });

      const publishedContent = publishLearningTestContent(draftContent);
      const previousVersion = await tx.learningTestVersion.findFirst({
        where: { testId: input.testId },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      });
      const versionNumber = (previousVersion?.versionNumber ?? 0) + 1;
      const version = await createLearningTestVersion(tx, {
        testId: input.testId,
        versionNumber,
        content: publishedContent,
      });

      await tx.learningTest.update({
        where: { id: input.testId },
        data: {
          currentVersionId: version.id,
          publishedAt: test.publishedAt ?? new Date(),
        },
      });

      const outcome = { testId: input.testId, versionNumber: version.versionNumber };
      await writeLearningAuthoringReceipt(tx, input.claims, outcome);
      return outcome;
    });
  }
}
