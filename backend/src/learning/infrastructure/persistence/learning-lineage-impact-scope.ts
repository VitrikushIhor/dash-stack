import type { Prisma } from '@prisma/client';
import {
  effectiveReviewVisibility,
  isVisibleToReviewer,
} from '../../domain/moderation/learning-moderation-review.policy';
import {
  isWithinEvidenceRetention,
  LEARNING_MODERATION_CASE_SCOPE,
  LEARNING_MODERATION_CASE_STATE,
} from '../../domain/moderation/learning-moderation';

export const LINEAGE_IMPACT_TEST_SELECT = {
  id: true,
  ownerUserId: true,
  visibility: true,
  publishedAt: true,
  currentVersionId: true,
  deletedAt: true,
  topicId: true,
  lineageId: true,
  lineage: { select: { rootId: true } },
  topic: { select: { id: true, visibility: true, deletedAt: true } },
} satisfies Prisma.LearningTestSelect;

export type LineageImpactTest = Prisma.LearningTestGetPayload<{
  select: typeof LINEAGE_IMPACT_TEST_SELECT;
}>;

type IdMatch = string | { readonly in: string[] };

export type CaseTargets = {
  readonly rootLineageId: IdMatch;
  readonly lineageId: IdMatch;
  readonly topicId: IdMatch | null;
};

export type ScopedModerationCase = {
  readonly scope: string;
  readonly state: string;
  readonly evidenceExpiresAt: Date | null;
  readonly rootLineageId: string | null;
  readonly topicId: string | null;
};

export type ActorModerationCase = ScopedModerationCase & {
  readonly testRestrictions: ReadonlyArray<{ readonly lineageId: string }>;
  readonly topicRestrictions: ReadonlyArray<{ readonly topicId: string }>;
};

export type ActiveRestrictions = {
  readonly lineageIds: ReadonlySet<string>;
  readonly topicIds: ReadonlySet<string>;
};

export type LineageImpactEligibility = {
  readonly actorUserId: string;
  readonly now: Date;
  readonly hasPrivateReviewAccess: boolean;
  readonly restrictions: ActiveRestrictions;
  readonly retentionCases: readonly ScopedModerationCase[];
  readonly actorCases: readonly ActorModerationCase[];
};

function retainedCaseState(now: Date): Prisma.LearningModerationCaseWhereInput {
  return {
    OR: [
      { state: LEARNING_MODERATION_CASE_STATE.OPEN },
      { state: LEARNING_MODERATION_CASE_STATE.CLOSED, evidenceExpiresAt: { gt: now } },
    ],
  };
}

function lineageCaseWhere(
  targets: CaseTargets,
  now: Date,
): Prisma.LearningModerationCaseWhereInput[] {
  return [
    {
      scope: LEARNING_MODERATION_CASE_SCOPE.TEST_LINEAGE,
      rootLineageId: targets.rootLineageId,
      ...retainedCaseState(now),
    },
    {
      scope: LEARNING_MODERATION_CASE_SCOPE.TEST,
      rootLineageId: targets.lineageId,
      ...retainedCaseState(now),
    },
  ];
}

function topicCaseWhere(topicId: IdMatch, now: Date): Prisma.LearningModerationCaseWhereInput {
  return { scope: LEARNING_MODERATION_CASE_SCOPE.TOPIC, topicId, ...retainedCaseState(now) };
}

export function retainedCasesWhere(
  targets: CaseTargets,
  now: Date,
): Prisma.LearningModerationCaseWhereInput {
  const topicCases = targets.topicId === null ? [] : [topicCaseWhere(targets.topicId, now)];
  return { OR: [...lineageCaseWhere(targets, now), ...topicCases] };
}

// Cases the actor opened, or restrictions they imposed, on any of the targets.
export function actorCasesWhere(
  actorUserId: string,
  targets: CaseTargets,
  now: Date,
): Prisma.LearningModerationCaseWhereInput {
  const topicCases =
    targets.topicId === null
      ? []
      : [
          topicCaseWhere(targets.topicId, now),
          { topicRestrictions: { some: { topicId: targets.topicId, liftedAt: null } } },
        ];
  return {
    openedByUserId: actorUserId,
    OR: [
      ...lineageCaseWhere(targets, now),
      { testRestrictions: { some: { lineageId: targets.lineageId, liftedAt: null } } },
      ...topicCases,
    ],
  };
}

export function isRestricted(test: LineageImpactTest, restrictions: ActiveRestrictions): boolean {
  if (restrictions.lineageIds.has(test.lineageId)) return true;
  return test.topicId !== null && restrictions.topicIds.has(test.topicId);
}

function caseCoversTest(moderationCase: ScopedModerationCase, test: LineageImpactTest): boolean {
  switch (moderationCase.scope) {
    case LEARNING_MODERATION_CASE_SCOPE.TEST_LINEAGE:
      return moderationCase.rootLineageId === test.lineage.rootId;
    case LEARNING_MODERATION_CASE_SCOPE.TEST:
      return moderationCase.rootLineageId === test.lineageId;
    case LEARNING_MODERATION_CASE_SCOPE.TOPIC:
      return moderationCase.topicId === test.topicId;
    default:
      return false;
  }
}

function hasRetainedCase(
  test: LineageImpactTest,
  context: LineageImpactEligibility,
  scopes: readonly string[],
): boolean {
  return context.retentionCases.some(
    (moderationCase) =>
      scopes.includes(moderationCase.scope) &&
      caseCoversTest(moderationCase, test) &&
      isWithinEvidenceRetention(moderationCase, context.now),
  );
}

const ANY_CASE_SCOPE: readonly string[] = Object.values(LEARNING_MODERATION_CASE_SCOPE);
const TOPIC_CASE_SCOPE: readonly string[] = [LEARNING_MODERATION_CASE_SCOPE.TOPIC];

// A deleted test stays visible while a restriction or a retained case still holds its evidence.
function isTestRetained(test: LineageImpactTest, context: LineageImpactEligibility): boolean {
  if (test.deletedAt === null) return true;
  return isRestricted(test, context.restrictions) || hasRetainedCase(test, context, ANY_CASE_SCOPE);
}

// Tests under a deleted topic are only shown when they are themselves deleted evidence.
function isTopicRetained(test: LineageImpactTest, context: LineageImpactEligibility): boolean {
  if (test.topic === null || test.topic.deletedAt === null) return true;
  if (test.deletedAt === null) return false;
  return (
    isRestricted(test, context.restrictions) || hasRetainedCase(test, context, TOPIC_CASE_SCOPE)
  );
}

function isActorCaseRelated(moderationCase: ActorModerationCase, test: LineageImpactTest): boolean {
  const opensTestCase =
    moderationCase.scope === LEARNING_MODERATION_CASE_SCOPE.TEST &&
    moderationCase.rootLineageId === test.lineageId;
  if (opensTestCase) return true;
  if (moderationCase.testRestrictions.some(({ lineageId }) => lineageId === test.lineageId)) {
    return true;
  }
  if (test.topicId === null) return false;
  return (
    moderationCase.topicId === test.topicId ||
    moderationCase.topicRestrictions.some(({ topicId }) => topicId === test.topicId)
  );
}

export function isEligibleLineageImpactTest(
  test: LineageImpactTest,
  context: LineageImpactEligibility,
): boolean {
  const visibility = effectiveReviewVisibility(test.visibility, test.topic?.visibility);
  return [
    test.ownerUserId !== context.actorUserId,
    test.publishedAt !== null,
    test.currentVersionId !== null,
    isTestRetained(test, context),
    isTopicRetained(test, context),
    isVisibleToReviewer(visibility, context.hasPrivateReviewAccess),
    !context.actorCases.some((moderationCase) => isActorCaseRelated(moderationCase, test)),
  ].every(Boolean);
}
