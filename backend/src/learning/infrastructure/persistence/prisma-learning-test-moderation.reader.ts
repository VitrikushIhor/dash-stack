import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import type {
  LearningTestModerationReaderPort,
  ReviewedLearningTest,
  ReviewLearningTestInput,
} from '../../application/ports/learning-test-moderation-reader.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_PLATFORM_ROLE_LOCK_KEY } from './learning-platform-role-lock';
import { learningTestOpeningVersionSelect } from './queries/learning-test-opening.select';
import { toPublishedLearningTestVersionFromPersistence } from './mappers/learning-test-content.persistence-mapper';

export class PrismaLearningTestModerationReader implements LearningTestModerationReaderPort {
  constructor(private readonly prisma: PrismaClient) {}

  async reviewPublishedTest(input: ReviewLearningTestInput): Promise<ReviewedLearningTest> {
    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;
        const roleAssignment = await transaction.platformRoleAssignment.findUnique({
          where: { userId: input.actorUserId },
          select: { role: true },
        });
        const role = roleAssignment?.role;
        if (role !== 'MODERATOR' && role !== 'SENIOR_MODERATOR' && role !== 'PLATFORM_ADMIN') {
          throw new ForbiddenException('Learning platform moderation role required');
        }

        const test = await transaction.learningTest.findUnique({
          where: { id: input.testId },
          select: {
            visibility: true,
            currentVersionId: true,
            deletedAt: true,
            lineageId: true,
            topicId: true,
            ownerUserId: true,
          },
        });
        if (test === null || test.currentVersionId === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        const visibility = test.visibility;
        if (
          visibility !== LEARNING_TEST_VISIBILITY.PUBLIC &&
          visibility !== LEARNING_TEST_VISIBILITY.UNLISTED &&
          visibility !== LEARNING_TEST_VISIBILITY.PRIVATE
        ) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (visibility === LEARNING_TEST_VISIBILITY.PRIVATE && role !== 'PLATFORM_ADMIN') {
          throw new ForbiddenException('Platform administrator role required for private content');
        }
        if (
          visibility === LEARNING_TEST_VISIBILITY.PRIVATE &&
          !isValidModerationReviewReason(input.reason ?? '')
        ) {
          throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
        }
        const now = new Date();

        const restriction = await transaction.learningTestRestriction.findFirst({
          where: { lineageId: test.lineageId, liftedAt: null },
          select: { caseId: true },
        });
        const retentionCase = await transaction.learningModerationCase.findFirst({
          where: {
            OR: [
              {
                scope: 'TEST',
                rootLineageId: test.lineageId,
                state: 'OPEN',
              },
              {
                scope: 'TEST_LINEAGE',
                testRestrictions: { some: { lineageId: test.lineageId } },
                OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
              },
              ...(test.topicId === null
                ? []
                : [
                    {
                      scope: 'TOPIC',
                      topicId: test.topicId,
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                  ]),
              ...(restriction === null
                ? []
                : [{ testRestrictions: { some: { lineageId: test.lineageId, liftedAt: null } } }]),
            ],
          },
          select: { id: true, openedByUserId: true },
        });
        if (test.deletedAt !== null && restriction === null && retentionCase === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (test.deletedAt !== null) {
          const selfModerationCase = await transaction.learningModerationCase.findFirst({
            where: {
              openedByUserId: input.actorUserId,
              OR: [
                {
                  scope: 'TEST',
                  rootLineageId: test.lineageId,
                  OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                },
                {
                  scope: 'TEST_LINEAGE',
                  testRestrictions: { some: { lineageId: test.lineageId } },
                  OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                },
                {
                  testRestrictions: { some: { lineageId: test.lineageId, liftedAt: null } },
                },
                ...(test.topicId === null
                  ? []
                  : [
                      {
                        scope: 'TOPIC',
                        topicId: test.topicId,
                        OR: [
                          { state: 'OPEN' },
                          { state: 'CLOSED', evidenceExpiresAt: { gt: new Date() } },
                        ],
                      },
                      {
                        topicRestrictions: {
                          some: { topicId: test.topicId, liftedAt: null },
                        },
                      },
                    ]),
              ],
            },
            select: { id: true },
          });
          if (test.ownerUserId === input.actorUserId || selfModerationCase !== null) {
            throw new ForbiddenException(
              'Staff cannot review retained content related to their own case',
            );
          }
        }
        const version = await transaction.learningTestVersion.findFirst({
          where: { id: test.currentVersionId, testId: input.testId },
          select: { ...learningTestOpeningVersionSelect, versionNumber: true },
        });
        if (version === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        const persistedVersion = toPublishedLearningTestVersionFromPersistence({
          id: version.id,
          schemaVersion: version.schemaVersion,
          title: version.title,
          description: version.description,
          groups: version.groups,
        });
        const privateReviewReason = input.reason;
        let auditReason = 'PUBLIC_OR_UNLISTED_CONTENT_REVIEW';
        if (visibility === LEARNING_TEST_VISIBILITY.PRIVATE && privateReviewReason === null) {
          throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
        }
        if (visibility === LEARNING_TEST_VISIBILITY.PRIVATE && privateReviewReason !== null) {
          auditReason = privateReviewReason.trim();
        }

        const occurredAt = new Date();
        await transaction.platformAuditEvent.create({
          data: {
            actorUserId: input.actorUserId,
            actorKey: `user:${input.actorUserId}`,
            action: 'MODERATION_TEST_REVIEWED',
            targetKind: 'TEST',
            targetId: input.testId,
            reason: auditReason,
            requestId: input.requestId,
            occurredAt,
            expiresAt: addYears(occurredAt, 1),
            details: {
              versionId: version.id,
              versionNumber: version.versionNumber,
              visibility,
              actorRole: role,
              isRestricted: restriction !== null,
            },
          },
        });

        return {
          testId: input.testId,
          versionNumber: version.versionNumber,
          visibility,
          isRestricted: restriction !== null,
          content: persistedVersion.content,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
