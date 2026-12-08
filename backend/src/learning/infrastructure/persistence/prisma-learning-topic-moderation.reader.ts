import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import {
  BadRequestException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import type {
  LearningTopicModerationReaderPort,
  ReviewedLearningTopic,
  ReviewLearningTopicInput,
} from '../../application/ports/learning-topic-moderation-reader.port';
import { parseLearningTopicDraft } from '../../application/validation/learning-topic-draft.schema';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_VISIBILITY } from '../../domain/enums/learning-test-visibility';
import type { PublishedLearningTopicContent } from '../../domain/topics/learning-topic-content.types';
import { LEARNING_PLATFORM_ROLE_LOCK_KEY } from './learning-platform-role-lock';
import { learningTestOpeningVersionSelect } from './queries/learning-test-opening.select';
import { toPublishedLearningTestVersionFromPersistence } from './mappers/learning-test-content.persistence-mapper';

export class PrismaLearningTopicModerationReader implements LearningTopicModerationReaderPort {
  constructor(private readonly prisma: PrismaClient) {}

  async reviewPublishedTopic(input: ReviewLearningTopicInput): Promise<ReviewedLearningTopic> {
    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;
        const assignment = await transaction.platformRoleAssignment.findUnique({
          where: { userId: input.actorUserId },
          select: { role: true },
        });
        const role = assignment?.role;
        if (role !== 'MODERATOR' && role !== 'SENIOR_MODERATOR' && role !== 'PLATFORM_ADMIN') {
          throw new ForbiddenException('Learning platform moderation role required');
        }

        const topic = await transaction.learningTopic.findUnique({
          where: { id: input.topicId },
          select: {
            visibility: true,
            currentVersionId: true,
            deletedAt: true,
            ownerUserId: true,
          },
        });
        if (topic === null || topic.currentVersionId === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
        }
        const visibility = topic.visibility;
        if (
          visibility !== LEARNING_TEST_VISIBILITY.PUBLIC &&
          visibility !== LEARNING_TEST_VISIBILITY.UNLISTED &&
          visibility !== LEARNING_TEST_VISIBILITY.PRIVATE
        ) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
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

        const topicRestriction = await transaction.learningTopicRestriction.findFirst({
          where: { topicId: input.topicId, liftedAt: null },
          select: { caseId: true },
        });
        const openTopicCase = await transaction.learningModerationCase.findFirst({
          where: { topicId: input.topicId, state: 'OPEN' },
          select: { id: true },
        });
        if (topic.deletedAt !== null && topicRestriction === null && openTopicCase === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
        }
        if (topic.deletedAt !== null) {
          const selfModerationCase = await transaction.learningModerationCase.findFirst({
            where: {
              openedByUserId: input.actorUserId,
              OR: [
                { topicId: input.topicId, state: 'OPEN' },
                { topicRestrictions: { some: { topicId: input.topicId, liftedAt: null } } },
              ],
            },
            select: { id: true },
          });
          if (topic.ownerUserId === input.actorUserId || selfModerationCase !== null) {
            throw new ForbiddenException(
              'Staff cannot review retained topic content related to their own case',
            );
          }
        }

        const topicVersion = await transaction.learningTopicVersion.findFirst({
          where: { id: topic.currentVersionId, topicId: input.topicId },
          select: {
            id: true,
            versionNumber: true,
            schemaVersion: true,
            title: true,
            description: true,
            englishLevel: true,
            materials: true,
            exercises: {
              orderBy: { position: 'asc' },
              select: { testId: true, testVersionId: true, position: true },
            },
          },
        });
        if (topicVersion === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
        }

        let content: PublishedLearningTopicContent;
        try {
          content = parseLearningTopicDraft({
            schemaVersion: topicVersion.schemaVersion,
            title: topicVersion.title,
            description: topicVersion.description,
            englishLevel: topicVersion.englishLevel,
            materials: topicVersion.materials,
          });
        } catch (error: unknown) {
          if (error instanceof BadRequestException) {
            throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_DRAFT);
          }
          throw error;
        }

        const testIds = topicVersion.exercises.map((exercise) => exercise.testId);
        const tests =
          testIds.length === 0
            ? []
            : await transaction.learningTest.findMany({
                where: { id: { in: testIds } },
                select: {
                  id: true,
                  lineageId: true,
                  deletedAt: true,
                  ownerUserId: true,
                },
              });
        const testsById = new Map(tests.map((test) => [test.id, test]));
        const lineages = tests.map((test) => test.lineageId);
        const restrictions =
          lineages.length === 0
            ? []
            : await transaction.learningTestRestriction.findMany({
                where: { lineageId: { in: lineages }, liftedAt: null },
                select: { lineageId: true },
              });
        const restrictedLineages = new Set(restrictions.map(({ lineageId }) => lineageId));
        const deletedTests = tests.filter((test) => test.deletedAt !== null);
        const deletedLineages = deletedTests.map((test) => test.lineageId);
        const now = new Date();
        const actorTopicCase =
          deletedTests.length === 0 || (topicRestriction === null && openTopicCase === null)
            ? null
            : await transaction.learningModerationCase.findFirst({
                where: {
                  openedByUserId: input.actorUserId,
                  OR: [
                    { topicId: input.topicId, state: 'OPEN' },
                    {
                      topicRestrictions: {
                        some: { topicId: input.topicId, liftedAt: null },
                      },
                    },
                  ],
                },
                select: { id: true },
              });
        const retainedCases =
          deletedTests.length === 0
            ? []
            : await transaction.learningModerationCase.findMany({
                where: {
                  OR: [
                    {
                      scope: 'TEST_LINEAGE',
                      testRestrictions: { some: { lineageId: { in: deletedLineages } } },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    {
                      scope: 'TEST',
                      rootLineageId: { in: deletedLineages },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    {
                      testRestrictions: {
                        some: { lineageId: { in: deletedLineages }, liftedAt: null },
                      },
                    },
                  ],
                },
                select: {
                  scope: true,
                  state: true,
                  rootLineageId: true,
                  openedByUserId: true,
                  testRestrictions: {
                    where: { lineageId: { in: deletedLineages } },
                    select: { lineageId: true },
                  },
                },
              });
        const exercises = topicVersion.exercises.flatMap((exercise) => {
          const test = testsById.get(exercise.testId);
          if (test === undefined) {
            throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
          }
          const relatedCases = retainedCases.filter(
            (moderationCase) =>
              (moderationCase.scope === 'TEST' &&
                moderationCase.rootLineageId === test.lineageId) ||
              moderationCase.testRestrictions.some(
                (restriction) => restriction.lineageId === test.lineageId,
              ),
          );
          if (test.deletedAt !== null) {
            if (
              (!restrictedLineages.has(test.lineageId) &&
                relatedCases.length === 0 &&
                topicRestriction === null &&
                openTopicCase === null) ||
              test.ownerUserId === input.actorUserId ||
              actorTopicCase !== null ||
              relatedCases.some(
                (moderationCase) => moderationCase.openedByUserId === input.actorUserId,
              )
            ) {
              return [];
            }
          }
          return [
            {
              testId: exercise.testId,
              testVersionId: exercise.testVersionId,
              lineageId: test.lineageId,
              isRestricted: restrictedLineages.has(test.lineageId),
            },
          ];
        });
        const exerciseVersions =
          exercises.length === 0
            ? []
            : await transaction.learningTestVersion.findMany({
                where: {
                  OR: exercises.map((exercise) => ({
                    id: exercise.testVersionId,
                    testId: exercise.testId,
                  })),
                },
                select: {
                  ...learningTestOpeningVersionSelect,
                  testId: true,
                  versionNumber: true,
                },
              });
        const versionsById = new Map(exerciseVersions.map((version) => [version.id, version]));
        const reviewedExercises = exercises.map((exercise) => {
          const version = versionsById.get(exercise.testVersionId);
          if (version === undefined || version.testId !== exercise.testId) {
            throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
          }
          const publishedVersion = toPublishedLearningTestVersionFromPersistence({
            id: version.id,
            schemaVersion: version.schemaVersion,
            title: version.title,
            description: version.description,
            groups: version.groups,
          });
          return {
            testId: exercise.testId,
            versionNumber: version.versionNumber,
            isRestricted: exercise.isRestricted,
            content: publishedVersion.content,
          };
        });

        const privateReviewReason = input.reason;
        const auditReason =
          visibility === LEARNING_TEST_VISIBILITY.PRIVATE
            ? (privateReviewReason ?? '').trim()
            : 'PUBLIC_OR_UNLISTED_CONTENT_REVIEW';
        const occurredAt = new Date();
        await transaction.platformAuditEvent.create({
          data: {
            actorUserId: input.actorUserId,
            actorKey: `user:${input.actorUserId}`,
            action: 'MODERATION_TOPIC_REVIEWED',
            targetKind: 'TOPIC',
            targetId: input.topicId,
            reason: auditReason,
            requestId: input.requestId,
            occurredAt,
            expiresAt: addYears(occurredAt, 1),
            details: {
              versionId: topicVersion.id,
              versionNumber: topicVersion.versionNumber,
              visibility,
              actorRole: role,
              isRestricted: topicRestriction !== null,
              exerciseCount: reviewedExercises.length,
            },
          },
        });
        return {
          topicId: input.topicId,
          versionNumber: topicVersion.versionNumber,
          visibility,
          isRestricted: topicRestriction !== null,
          content,
          exercises: reviewedExercises,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
