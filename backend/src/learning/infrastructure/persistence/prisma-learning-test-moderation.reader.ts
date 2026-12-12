import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import type { ReviewLearningTestCommand } from '../../application/commands/review-learning-test.command';
import type { ReviewedLearningTest } from '../../application/dto/reviewed-learning-test';
import type { LearningTestModerationReaderPort } from '../../application/ports/learning-test-moderation-reader.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_TEST_VISIBILITY,
  type LearningTestVisibility,
} from '../../domain/enums/learning-test-visibility';
import { isValidReviewReason } from '../../domain/moderation/is-valid-review-reason';
import {
  LEARNING_MODERATION_CASE_STATE,
  LEARNING_MODERATION_REVIEW,
} from '../../domain/moderation/learning-moderation';
import {
  LEARNING_PLATFORM_AUDIT,
  learningPlatformUserActorKey,
} from '../../domain/platform/learning-platform-audit';
import {
  LEARNING_PLATFORM_ROLE,
  isLearningPlatformRole,
  type LearningPlatformRole,
} from '../../domain/platform/learning-platform-role';
import { lockLearningPlatformRolesForRead } from './learning-platform-role-lock';
import { toPublishedLearningTestVersionFromPersistence } from './mappers/learning-test-content.persistence-mapper';
import { learningTestOpeningVersionSelect } from './queries/learning-test-opening.select';

// Embedded topic tests have no visibility, so they never match the standalone review route.
const REVIEWABLE_VISIBILITIES: ReadonlySet<string> = new Set([
  LEARNING_TEST_VISIBILITY.PUBLIC,
  LEARNING_TEST_VISIBILITY.UNLISTED,
  LEARNING_TEST_VISIBILITY.PRIVATE,
]);

type ReviewableTest = {
  readonly visibility: LearningTestVisibility;
  readonly currentVersionId: string;
  readonly deletedAt: Date | null;
  readonly lineageId: string;
  readonly topicId: string | null;
  readonly ownerUserId: string | null;
};

function isReviewableVisibility(visibility: string | null): visibility is LearningTestVisibility {
  return visibility !== null && REVIEWABLE_VISIBILITIES.has(visibility);
}

function openCaseFor(test: ReviewableTest): Prisma.LearningModerationCaseWhereInput {
  return {
    state: LEARNING_MODERATION_CASE_STATE.OPEN,
    OR: [
      { rootLineageId: test.lineageId },
      ...(test.topicId === null ? [] : [{ topicId: test.topicId }]),
    ],
  };
}

function activeRestrictionCaseFor(lineageId: string): Prisma.LearningModerationCaseWhereInput {
  return { testRestrictions: { some: { lineageId, liftedAt: null } } };
}

// Every platform role may moderate; private content additionally needs an administrator and a reason.
function assertCanReview(
  visibility: LearningTestVisibility,
  role: LearningPlatformRole,
  reason: string | null,
): void {
  if (visibility !== LEARNING_TEST_VISIBILITY.PRIVATE) return;
  if (role !== LEARNING_PLATFORM_ROLE.PLATFORM_ADMIN) {
    throw new ForbiddenException(LEARNING_ERRORS.PRIVATE_REVIEW_REQUIRES_ADMIN);
  }
  if (!isValidReviewReason(reason ?? '')) {
    throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
  }
}

function auditReasonFor(visibility: LearningTestVisibility, reason: string | null): string {
  if (visibility === LEARNING_TEST_VISIBILITY.PRIVATE && reason !== null) return reason.trim();
  return LEARNING_MODERATION_REVIEW.PUBLIC_REVIEW_REASON;
}

export class PrismaLearningTestModerationReader implements LearningTestModerationReaderPort {
  constructor(private readonly prisma: PrismaClient) {}

  async reviewPublishedTest(command: ReviewLearningTestCommand): Promise<ReviewedLearningTest> {
    return this.prisma.$transaction(
      async (transaction) => {
        await lockLearningPlatformRolesForRead(transaction);
        const role = await this.readModerationRole(transaction, command.actorUserId);
        const test = await this.readReviewableTest(transaction, command.testId);
        assertCanReview(test.visibility, role, command.reason);

        const restriction = await transaction.learningTestRestriction.findFirst({
          where: { lineageId: test.lineageId, liftedAt: null },
          select: { caseId: true },
        });
        const isRestricted = restriction !== null;
        if (test.deletedAt !== null) {
          await this.assertRetainedForReviewer(transaction, test, isRestricted, command);
        }

        const version = await transaction.learningTestVersion.findFirst({
          where: { id: test.currentVersionId, testId: command.testId },
          select: { ...learningTestOpeningVersionSelect, versionNumber: true },
        });
        if (version === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        const { content } = toPublishedLearningTestVersionFromPersistence({
          id: version.id,
          schemaVersion: version.schemaVersion,
          title: version.title,
          description: version.description,
          groups: version.groups,
        });

        const occurredAt = new Date();
        await transaction.platformAuditEvent.create({
          data: {
            actorUserId: command.actorUserId,
            actorKey: learningPlatformUserActorKey(command.actorUserId),
            action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_TEST_REVIEWED,
            targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.TEST,
            targetId: command.testId,
            reason: auditReasonFor(test.visibility, command.reason),
            requestId: command.requestId,
            occurredAt,
            expiresAt: addYears(occurredAt, LEARNING_PLATFORM_AUDIT.RETENTION_YEARS),
            details: {
              versionId: version.id,
              versionNumber: version.versionNumber,
              visibility: test.visibility,
              actorRole: role,
              isRestricted,
            },
          },
        });

        return {
          testId: command.testId,
          versionNumber: version.versionNumber,
          visibility: test.visibility,
          isRestricted,
          content,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  private async readModerationRole(
    transaction: Prisma.TransactionClient,
    actorUserId: string,
  ): Promise<LearningPlatformRole> {
    const assignment = await transaction.platformRoleAssignment.findUnique({
      where: { userId: actorUserId },
      select: { role: true },
    });
    if (!isLearningPlatformRole(assignment?.role)) {
      throw new ForbiddenException(LEARNING_ERRORS.MODERATION_ROLE_REQUIRED);
    }
    return assignment.role;
  }

  private async readReviewableTest(
    transaction: Prisma.TransactionClient,
    testId: string,
  ): Promise<ReviewableTest> {
    const test = await transaction.learningTest.findUnique({
      where: { id: testId },
      select: {
        visibility: true,
        currentVersionId: true,
        deletedAt: true,
        lineageId: true,
        topicId: true,
        ownerUserId: true,
      },
    });
    if (test?.currentVersionId == null || !isReviewableVisibility(test.visibility)) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
    }
    return { ...test, visibility: test.visibility, currentVersionId: test.currentVersionId };
  }

  // Deleted content stays reviewable only while a case or restriction retains it, and never by
  // its owner or by staff who opened a related case.
  private async assertRetainedForReviewer(
    transaction: Prisma.TransactionClient,
    test: ReviewableTest,
    isRestricted: boolean,
    command: ReviewLearningTestCommand,
  ): Promise<void> {
    const retentionCase = await transaction.learningModerationCase.findFirst({
      where: {
        OR: [
          openCaseFor(test),
          ...(isRestricted ? [activeRestrictionCaseFor(test.lineageId)] : []),
        ],
      },
      select: { id: true, openedByUserId: true },
    });
    if (!isRestricted && retentionCase === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
    }

    const selfModerationCase = await transaction.learningModerationCase.findFirst({
      where: {
        openedByUserId: command.actorUserId,
        OR: [openCaseFor(test), activeRestrictionCaseFor(test.lineageId)],
      },
      select: { id: true },
    });
    if (test.ownerUserId === command.actorUserId || selfModerationCase !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.SELF_MODERATION_REVIEW);
    }
  }
}
