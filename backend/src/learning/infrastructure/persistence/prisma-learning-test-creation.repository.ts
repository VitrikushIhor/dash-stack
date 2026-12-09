import { PrismaService } from 'nestjs-prisma';
import {
  type CreatedLearningTest,
  type CreateLearningTestInput,
  type LearningTestCreationRepositoryPort,
} from '../../application/ports/learning-test-creation.repository.port';
import { Injectable } from '@nestjs/common';
import { NotFoundException } from '@common/exceptions/domain.exception';
import { randomUUID } from 'node:crypto';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';

@Injectable()
export class PrismaLearningTestCreationRepository implements LearningTestCreationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async createOwnedTest(input: CreateLearningTestInput): Promise<CreatedLearningTest> {
    return this.prisma.$transaction(async (tx) => {
      const authors = await tx.$queryRaw<Array<{ readonly id: string }>>`
        SELECT "id" FROM "User"
        WHERE "id" = ${input.actorUserId} AND "deleted_at" IS NULL
        FOR UPDATE
      `;
      if (authors.length === 0) {
        throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_AUTHOR_NOT_FOUND);
      }

      const lineageId = randomUUID();

      await tx.learningLineage.create({
        data: {
          id: lineageId,
          rootId: lineageId,
        },
      });

      const test = await tx.learningTest.create({
        data: {
          ownerUserId: input.actorUserId,
          lineageId,
          visibility: LEARNING_TEST_VISIBILITY.PRIVATE,
        },
        select: { id: true },
      });

      const emptyDocument = {
        schemaVersion: 1,
        type: 'doc',
        content: [],
      };

      const draft = await tx.learningTestDraft.create({
        data: {
          testId: test.id,
          groups: {
            create: {
              groupKey: randomUUID(),
              position: 0,
              instruction: emptyDocument,
              material: emptyDocument,
            },
          },
        },
        select: {
          testId: true,
          revision: true,
        },
      });

      return draft;
    });
  }
}
