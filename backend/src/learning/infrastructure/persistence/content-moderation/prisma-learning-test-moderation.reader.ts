import { Prisma, PrismaClient } from '@prisma/client';
import {
  ForbiddenException,
  NotFoundException,
} from '../../../../common/exceptions/domain.exception';
import type { ReviewLearningTestCommand } from '../../../application/commands/content-moderation/review-learning-test.command';
import type { ReviewedLearningTest } from '../../../application/dto/content-moderation/reviewed-learning-test';
import type { LearningTestModerationReaderPort } from '../../../application/ports/content-moderation/learning-test-moderation-reader.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';
import {
  LEARNING_MODERATION_CASE_SCOPE,
  LEARNING_MODERATION_CASE_STATE,
} from '../../../domain/moderation/learning-moderation';
import {
  assertCanReviewVisibility,
  isReviewableVisibility,
  moderationReviewAuditReason,
} from '../../../domain/moderation/learning-moderation-review.policy';
import { LEARNING_PLATFORM_AUDIT } from '../../../domain/platform/learning-platform-audit';
import {
  activeTestRestrictionWhere,
  actorCasesWhere,
  lineageBlockCaseWhere,
  topicCaseWhere,
} from './learning-moderation-case-where';
import { readModerationRole, writeModerationReviewAudit } from './learning-moderation-review';
import { lockLearningPlatformRolesForRead } from '../platform-administration/learning-platform-role-lock';
import { toPublishedLearningTestVersionFromPersistence } from '../mappers/learning-test-content.persistence-mapper';
import { learningTestOpeningVersionSelect } from '../queries/learning-test-opening.select';

type ReviewableTest = {
  readonly visibility: LearningTestVisibility;
  readonly currentVersionId: string;
  readonly deletedAt: Date | null;
  readonly lineageId: string;
  readonly topicId: string | null;
  readonly ownerUserId: string | null;
};

// Cases that keep a deleted test's evidence: its open test case, a retained lineage block or topic case.
function retainingCasesFor(
  test: ReviewableTest,
  now: Date,
): Prisma.LearningModerationCaseWhereInput[] {
  const openTestCase = {
    scope: LEARNING_MODERATION_CASE_SCOPE.TEST,
    rootLineageId: test.lineageId,
    state: LEARNING_MODERATION_CASE_STATE.OPEN,
  };
  const topicCases = test.topicId === null ? [] : [topicCaseWhere(test.topicId, now)];
  return [openTestCase, lineageBlockCaseWhere(test.lineageId, now), ...topicCases];
}

export class PrismaLearningTestModerationReader implements LearningTestModerationReaderPort {
  constructor(private readonly prisma: PrismaClient) {}

  async reviewPublishedTest(command: ReviewLearningTestCommand): Promise<ReviewedLearningTest> {
    return this.prisma.$transaction(
      async (transaction) => {
        await lockLearningPlatformRolesForRead(transaction);
        const role = await readModerationRole(transaction, command.actorUserId);
        const test = await this.readReviewableTest(transaction, command.testId);
        assertCanReviewVisibility(test.visibility, role, command.reason);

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

        await writeModerationReviewAudit(transaction, {
          actorUserId: command.actorUserId,
          requestId: command.requestId,
          action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_TEST_REVIEWED,
          targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.TEST,
          targetId: command.testId,
          reason: moderationReviewAuditReason(test.visibility, command.reason),
          details: {
            versionId: version.id,
            versionNumber: version.versionNumber,
            visibility: test.visibility,
            actorRole: role,
            isRestricted,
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
    const now = new Date();
    const retentionCase = await transaction.learningModerationCase.findFirst({
      where: {
        OR: [
          ...retainingCasesFor(test, now),
          ...(isRestricted ? [activeTestRestrictionWhere(test.lineageId)] : []),
        ],
      },
      select: { id: true, openedByUserId: true },
    });
    if (!isRestricted && retentionCase === null) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
    }

    const selfModerationCase = await transaction.learningModerationCase.findFirst({
      where: actorCasesWhere(
        command.actorUserId,
        { lineageIds: test.lineageId, topicIds: test.topicId },
        now,
      ),
      select: { id: true },
    });
    if (test.ownerUserId === command.actorUserId || selfModerationCase !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.SELF_MODERATION_REVIEW);
    }
  }
}
