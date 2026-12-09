import {
  readLearningAuthoringReceipt,
  writeLearningAuthoringReceipt,
} from './learning-authoring-receipt';
import { parseLearningVisibilityReceiptOutcome } from './mappers/learning-receipt.persistence-mapper';
import { Injectable } from '@nestjs/common';
import { PrismaService } from 'nestjs-prisma';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@common/exceptions/domain.exception';
import type {
  ChangedLearningTestVisibility,
  ChangeLearningTestVisibilityInput,
  LearningTestVisibilityRepositoryPort,
} from '../../application/ports/learning-test-visibility.repository.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

@Injectable()
export class PrismaLearningTestVisibilityRepository implements LearningTestVisibilityRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async changeOwnedTestVisibility(
    input: ChangeLearningTestVisibilityInput,
  ): Promise<ChangedLearningTestVisibility> {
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
          accessRevision: true,
          visibility: true,
          lineage: { select: { rootId: true } },
        },
      });

      if (test === null || test.deletedAt !== null || test.ownerUserId !== input.actorUserId) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_DRAFT_NOT_FOUND);
      }

      if (test.topicId !== reference.topicId || test.lineage.rootId !== reference.lineage.rootId) {
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_BINDING_CHANGED);
      }

      if (test.topicId !== null) {
        throw new BadRequestException(LEARNING_ERRORS.EMBEDDED_TEST_VISIBILITY_MANAGED_BY_TOPIC);
      }

      const restriction = await tx.learningTestRestriction.findFirst({
        where: { lineageId: test.lineageId, liftedAt: null },
        select: { caseId: true },
      });
      if (restriction !== null) {
        throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
      }

      const receipt = await readLearningAuthoringReceipt(tx, input.claims);
      if (receipt !== null) return parseLearningVisibilityReceiptOutcome(receipt);
      if (test.accessRevision !== input.expectedAccessRevision)
        throw new ConflictException(LEARNING_ERRORS.LEARNING_TEST_ACCESS_REVISION_CONFLICT);

      if (test.visibility === input.visibility) {
        const outcome = {
          testId: input.testId,
          visibility: input.visibility,
          accessRevision: test.accessRevision,
        };
        await writeLearningAuthoringReceipt(tx, input.claims, outcome);
        return outcome;
      }

      const updated = await tx.learningTest.update({
        where: { id: input.testId },
        data: {
          visibility: input.visibility,
          accessRevision: { increment: 1 },
        },
        select: { id: true, visibility: true, accessRevision: true },
      });

      const outcome = {
        testId: updated.id,
        visibility: input.visibility,
        accessRevision: updated.accessRevision,
      };
      await writeLearningAuthoringReceipt(tx, input.claims, outcome);
      return outcome;
    });
  }
}
