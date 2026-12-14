import type { Prisma } from '@prisma/client';
import {
  LEARNING_MODERATION_CASE_SCOPE,
  LEARNING_MODERATION_CASE_STATE,
} from '../../../domain/moderation/learning-moderation';

type CaseWhere = Prisma.LearningModerationCaseWhereInput;

export type IdMatch = string | { readonly in: string[] };

export type CaseTargets = {
  readonly lineageIds: IdMatch;
  readonly topicIds: IdMatch | null;
};

// Open cases always retain evidence; closed cases until their evidence expires.
export function retainedCaseState(now: Date): CaseWhere {
  return {
    OR: [
      { state: LEARNING_MODERATION_CASE_STATE.OPEN },
      { state: LEARNING_MODERATION_CASE_STATE.CLOSED, evidenceExpiresAt: { gt: now } },
    ],
  };
}

// Lineage-block cases reach their tests through restrictions, including lifted ones.
export function lineageBlockCaseWhere(lineageId: IdMatch, now: Date): CaseWhere {
  return { testRestrictions: { some: { lineageId } }, ...retainedCaseState(now) };
}

export function testCaseWhere(lineageId: IdMatch, now: Date): CaseWhere {
  return {
    scope: LEARNING_MODERATION_CASE_SCOPE.TEST,
    rootLineageId: lineageId,
    ...retainedCaseState(now),
  };
}

export function topicCaseWhere(topicId: IdMatch, now: Date): CaseWhere {
  return { scope: LEARNING_MODERATION_CASE_SCOPE.TOPIC, topicId, ...retainedCaseState(now) };
}

export function activeTestRestrictionWhere(lineageId: IdMatch): CaseWhere {
  return { testRestrictions: { some: { lineageId, liftedAt: null } } };
}

function activeTopicRestrictionWhere(topicId: IdMatch): CaseWhere {
  return { topicRestrictions: { some: { topicId, liftedAt: null } } };
}

export function retainedCasesWhere(targets: CaseTargets, now: Date): CaseWhere {
  const topicCases = targets.topicIds === null ? [] : [topicCaseWhere(targets.topicIds, now)];
  return {
    OR: [
      lineageBlockCaseWhere(targets.lineageIds, now),
      testCaseWhere(targets.lineageIds, now),
      ...topicCases,
    ],
  };
}

// Cases the actor opened, or restrictions they imposed, on any of the targets.
export function actorCasesWhere(actorUserId: string, targets: CaseTargets, now: Date): CaseWhere {
  const topicCases =
    targets.topicIds === null
      ? []
      : [topicCaseWhere(targets.topicIds, now), activeTopicRestrictionWhere(targets.topicIds)];
  return {
    openedByUserId: actorUserId,
    OR: [
      lineageBlockCaseWhere(targets.lineageIds, now),
      testCaseWhere(targets.lineageIds, now),
      activeTestRestrictionWhere(targets.lineageIds),
      ...topicCases,
    ],
  };
}
