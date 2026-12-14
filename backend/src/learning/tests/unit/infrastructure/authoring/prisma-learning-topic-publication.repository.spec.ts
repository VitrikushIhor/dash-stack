import type { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { ForbiddenException } from '../../../../../common/exceptions/domain.exception';
import { LEARNING_ERRORS } from '../../../../domain/constant/learning-errors';
import { PrismaLearningTopicPublicationRepository } from '../../../../infrastructure/persistence/authoring/prisma-learning-topic-publication.repository';
import { createAuthoringClaims } from '../../../fixtures/learning-operation-tickets';

describe('PrismaLearningTopicPublicationRepository access ordering', () => {
  it.each(['topic', 'exercise'] as const)(
    'should_check_%s_restrictions_before_loading_private_content',
    async (restrictedResource) => {
      const topicSnapshot = {
        ownerUserId: 'owner-1',
        deletedAt: null,
        currentVersionId: null,
        publishedAt: null,
        draft: {
          revision: 1,
          exercises: [
            {
              testId: 'test-1',
              test: {
                ownerUserId: 'owner-1',
                deletedAt: null,
                topicId: 'topic-1',
                lineageId: 'lineage-1',
                lineage: { rootId: 'lineage-1' },
              },
            },
          ],
        },
      };
      const findUnique = jest.fn(
        async (_args: Prisma.LearningTopicFindUniqueArgs) => topicSnapshot,
      );
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'owner-1' }]),
        learningTopic: { findUnique },
        learningTopicRestriction: {
          findFirst: jest
            .fn()
            .mockResolvedValue(restrictedResource === 'topic' ? { caseId: 'case-1' } : null),
        },
        learningTest: { update: jest.fn() },
        learningTestRestriction: {
          findFirst: jest
            .fn()
            .mockResolvedValue(restrictedResource === 'exercise' ? { caseId: 'case-2' } : null),
        },
      } as unknown as Prisma.TransactionClient;
      const prisma = {
        $transaction: jest.fn(
          async <T>(operation: (client: Prisma.TransactionClient) => Promise<T>) => operation(tx),
        ),
      } as unknown as PrismaService;
      const repository = new PrismaLearningTopicPublicationRepository(prisma);
      const claims = createAuthoringClaims(
        { operationName: 'PUBLISH_TOPIC', topicId: 'topic-1', revision: 1 },
        'owner-1',
      );

      const restrictedCode =
        restrictedResource === 'topic'
          ? LEARNING_ERRORS.TOPIC_IS_RESTRICTED
          : LEARNING_ERRORS.TEST_IS_RESTRICTED;
      await expect(
        repository.publishOwnedTopic({
          topicId: 'topic-1',
          actorUserId: 'owner-1',
          expectedRevision: 1,
          claims,
        }),
      ).rejects.toEqual(new ForbiddenException(restrictedCode));
      expect(findUnique).toHaveBeenCalledTimes(2);
      const selects = findUnique.mock.calls.map(([args]) => JSON.stringify(args.select)).join(' ');
      expect(selects).not.toMatch(/"materials":true|"questions":true|"solution":true/);
    },
  );
});
