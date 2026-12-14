import { Prisma, PrismaClient } from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../../common/exceptions/domain.exception';
import type { ReviewLearningTopicCommand } from '../../../application/commands/content-moderation/review-learning-topic.command';
import type { ReviewedLearningTopic } from '../../../application/dto/content-moderation/reviewed-learning-topic';
import type { LearningTopicModerationReaderPort } from '../../../application/ports/content-moderation/learning-topic-moderation-reader.port';
import { parseLearningTopicDraft } from '../../../application/validation/authoring/learning-topic-draft.schema';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';
import { LEARNING_MODERATION_CASE_STATE } from '../../../domain/moderation/learning-moderation';
import {
  assertCanReviewVisibility,
  isReviewableVisibility,
  moderationReviewAuditReason,
} from '../../../domain/moderation/learning-moderation-review.policy';
import { LEARNING_PLATFORM_AUDIT } from '../../../domain/platform/learning-platform-audit';
import type { LearningTopicDraftContent } from '../../../domain/topics/learning-topic-content.types';
import { readModerationRole, writeModerationReviewAudit } from './learning-moderation-review';
import { lockLearningPlatformRolesForRead } from '../platform-administration/learning-platform-role-lock';
import { actorTopicCaseWhere, reviewTopicExercises } from './learning-topic-exercise-review';

type ReviewableTopic = {
  readonly visibility: LearningTestVisibility;
  readonly currentVersionId: string;
  readonly deletedAt: Date | null;
  readonly ownerUserId: string | null;
};

const topicVersionSelect = {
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
} satisfies Prisma.LearningTopicVersionSelect;

type ReviewedTopicVersion = Prisma.LearningTopicVersionGetPayload<{
  select: typeof topicVersionSelect;
}>;

function parsePublishedTopicContent(version: ReviewedTopicVersion): LearningTopicDraftContent {
  try {
    return parseLearningTopicDraft({
      schemaVersion: version.schemaVersion,
      title: version.title,
      description: version.description,
      englishLevel: version.englishLevel,
      materials: version.materials,
    });
  } catch (error: unknown) {
    if (error instanceof BadRequestException) {
      throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_DRAFT);
    }
    throw error;
  }
}

export class PrismaLearningTopicModerationReader implements LearningTopicModerationReaderPort {
  constructor(private readonly prisma: PrismaClient) {}

  async reviewPublishedTopic(command: ReviewLearningTopicCommand): Promise<ReviewedLearningTopic> {
    return this.prisma.$transaction(
      async (transaction) => {
        await lockLearningPlatformRolesForRead(transaction);
        const role = await readModerationRole(transaction, command.actorUserId);
        const topic = await this.readReviewableTopic(transaction, command.topicId);
        assertCanReviewVisibility(topic.visibility, role, command.reason);

        const topicRestriction = await transaction.learningTopicRestriction.findFirst({
          where: { topicId: command.topicId, liftedAt: null },
          select: { caseId: true },
        });
        const openTopicCase = await transaction.learningModerationCase.findFirst({
          where: { topicId: command.topicId, state: LEARNING_MODERATION_CASE_STATE.OPEN },
          select: { id: true },
        });
        const isRestricted = topicRestriction !== null;
        const isTopicRetained = isRestricted || openTopicCase !== null;
        if (topic.deletedAt !== null) {
          await this.assertRetainedForReviewer(transaction, topic, isTopicRetained, command);
        }

        const version = await transaction.learningTopicVersion.findFirst({
          where: { id: topic.currentVersionId, topicId: command.topicId },
          select: topicVersionSelect,
        });
        if (version === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
        }
        const content = parsePublishedTopicContent(version);
        const exercises = await reviewTopicExercises(transaction, version.exercises, {
          topicId: command.topicId,
          actorUserId: command.actorUserId,
          isTopicRetained,
        });

        await writeModerationReviewAudit(transaction, {
          actorUserId: command.actorUserId,
          requestId: command.requestId,
          action: LEARNING_PLATFORM_AUDIT.ACTION.MODERATION_TOPIC_REVIEWED,
          targetKind: LEARNING_PLATFORM_AUDIT.TARGET_KIND.TOPIC,
          targetId: command.topicId,
          reason: moderationReviewAuditReason(topic.visibility, command.reason),
          details: {
            versionId: version.id,
            versionNumber: version.versionNumber,
            visibility: topic.visibility,
            actorRole: role,
            isRestricted,
            exerciseCount: exercises.length,
          },
        });
        return {
          topicId: command.topicId,
          versionNumber: version.versionNumber,
          visibility: topic.visibility,
          isRestricted,
          content,
          exercises,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  private async readReviewableTopic(
    transaction: Prisma.TransactionClient,
    topicId: string,
  ): Promise<ReviewableTopic> {
    const topic = await transaction.learningTopic.findUnique({
      where: { id: topicId },
      select: { visibility: true, currentVersionId: true, deletedAt: true, ownerUserId: true },
    });
    if (topic?.currentVersionId == null || !isReviewableVisibility(topic.visibility)) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
    }
    return { ...topic, visibility: topic.visibility, currentVersionId: topic.currentVersionId };
  }

  // A deleted topic stays reviewable only while a case or restriction retains it, and never by
  // its owner or by staff who opened a related case.
  private async assertRetainedForReviewer(
    transaction: Prisma.TransactionClient,
    topic: ReviewableTopic,
    isTopicRetained: boolean,
    command: ReviewLearningTopicCommand,
  ): Promise<void> {
    if (!isTopicRetained) {
      throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_NOT_FOUND);
    }
    const selfModerationCase = await transaction.learningModerationCase.findFirst({
      where: actorTopicCaseWhere(command.actorUserId, command.topicId),
      select: { id: true },
    });
    if (topic.ownerUserId === command.actorUserId || selfModerationCase !== null) {
      throw new ForbiddenException(LEARNING_ERRORS.SELF_MODERATION_TOPIC_REVIEW);
    }
  }
}
