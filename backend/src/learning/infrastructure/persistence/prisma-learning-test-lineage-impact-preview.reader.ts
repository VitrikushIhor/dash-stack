import { Prisma, PrismaClient } from '@prisma/client';
import { addYears } from 'date-fns';
import {
  BadRequestException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
} from '../../../common/exceptions/domain.exception';
import type {
  LearningTestLineageImpactEntry,
  LearningTestLineageImpactPreview,
  LearningTestLineageImpactPreviewReaderPort,
  PreviewLearningTestLineageImpactInput,
} from '../../application/ports/learning-test-lineage-impact-preview.reader.port';
import { isValidModerationReviewReason } from '../../domain/moderation/is-valid-review-reason';
import { collectLearningLineageSubtree } from '../../domain/moderation/collect-learning-lineage-subtree';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_TEST_VISIBILITY,
  type LearningTestVisibility,
} from '../../domain/enums/learning-test-visibility';
import { LEARNING_PLATFORM_ROLE_LOCK_KEY } from './learning-platform-role-lock';

export class PrismaLearningTestLineageImpactPreviewReader implements LearningTestLineageImpactPreviewReaderPort {
  constructor(private readonly prisma: PrismaClient) {}

  async previewLineageBlockImpact(
    input: PreviewLearningTestLineageImpactInput,
  ): Promise<LearningTestLineageImpactPreview> {
    return this.prisma.$transaction(
      async (transaction) => {
        const now = new Date();
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${LEARNING_PLATFORM_ROLE_LOCK_KEY}, 0))`;
        const assignment = await transaction.platformRoleAssignment.findUnique({
          where: { userId: input.actorUserId },
          select: { role: true },
        });
        const role = assignment?.role;
        if (role !== 'SENIOR_MODERATOR' && role !== 'PLATFORM_ADMIN') {
          throw new ForbiddenException('Senior moderator role required for lineage preview');
        }

        const initialAnchor = await transaction.learningTest.findUnique({
          where: { id: input.testId },
          select: {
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
          },
        });
        if (initialAnchor === null || initialAnchor.deletedAt !== null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        const anchorRootId = initialAnchor.lineage.rootId;
        const lockedRoots = await transaction.$queryRaw<Array<{ treeRevision: number }>>`
          SELECT "tree_revision" AS "treeRevision"
          FROM "learning_test_lineage"
          WHERE "id" = ${anchorRootId}
          FOR SHARE
        `;
        const root = lockedRoots[0];
        if (root === undefined) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (initialAnchor.topicId !== null) {
          await transaction.$queryRaw`
            SELECT "id"
            FROM "learning_topics"
            WHERE "id" = ${initialAnchor.topicId}
            FOR SHARE
          `;
        }
        await transaction.$queryRaw`
          SELECT "id"
          FROM "learning_tests"
          WHERE "id" = ${initialAnchor.id}
          FOR SHARE
        `;
        const anchor = await transaction.learningTest.findUnique({
          where: { id: input.testId },
          select: {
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
          },
        });
        if (anchor === null || anchor.deletedAt !== null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (anchor.lineage.rootId !== anchorRootId || anchor.topicId !== initialAnchor.topicId) {
          throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
        }
        const treeLineages = await transaction.learningLineage.findMany({
          where: { rootId: anchor.lineage.rootId },
          orderBy: { id: 'asc' },
          select: { id: true, parentId: true },
        });
        const scopeLineageIds = collectLearningLineageSubtree(treeLineages, anchor.lineageId);
        if (scopeLineageIds.length === 0) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        if (anchor.ownerUserId === input.actorUserId) {
          throw new ForbiddenException('Staff cannot preview a lineage containing their own test');
        }
        const anchorIsPublished = anchor.publishedAt !== null && anchor.currentVersionId !== null;
        const anchorVisibility = anchorIsPublished
          ? this.resolveVisibility(anchor.visibility, anchor.topic?.visibility)
          : null;
        if (anchorIsPublished && anchorVisibility === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
        }
        const hasPrivateReviewAccess =
          role === 'PLATFORM_ADMIN' && isValidModerationReviewReason(input.reason ?? '');
        if (
          anchorVisibility === LEARNING_TEST_VISIBILITY.PRIVATE &&
          role === 'PLATFORM_ADMIN' &&
          !hasPrivateReviewAccess
        ) {
          throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REASON);
        }
        const anchorTopicIds = anchor.topicId === null ? [] : [anchor.topicId];
        const actorAnchorCase = await transaction.learningModerationCase.findFirst({
          where: {
            openedByUserId: input.actorUserId,
            OR: [
              {
                scope: 'TEST_LINEAGE',
                rootLineageId: { in: scopeLineageIds },
                OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
              },
              {
                scope: 'TEST',
                rootLineageId: { in: scopeLineageIds },
                OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
              },
              {
                testRestrictions: {
                  some: { lineageId: { in: scopeLineageIds }, liftedAt: null },
                },
              },
              {
                testRestrictions: { some: { lineageId: { in: scopeLineageIds } } },
                OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
              },
              ...(anchorTopicIds.length === 0
                ? []
                : [
                    {
                      scope: 'TOPIC',
                      topicId: { in: anchorTopicIds },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    {
                      topicRestrictions: {
                        some: { topicId: { in: anchorTopicIds }, liftedAt: null },
                      },
                    },
                  ]),
            ],
          },
          select: { id: true },
        });
        if (actorAnchorCase !== null) {
          throw new ForbiddenException(
            'Staff cannot preview content related to a case they opened',
          );
        }
        if (anchor.deletedAt !== null) {
          const [testRestrictions, topicRestrictions, retainedCases] = await Promise.all([
            transaction.learningTestRestriction.findMany({
              where: { lineageId: anchor.lineageId, liftedAt: null },
              select: { lineageId: true },
            }),
            anchor.topicId === null
              ? Promise.resolve([])
              : transaction.learningTopicRestriction.findMany({
                  where: { topicId: anchor.topicId, liftedAt: null },
                  select: { topicId: true },
                }),
            transaction.learningModerationCase.findMany({
              where: {
                OR: [
                  {
                    scope: 'TEST_LINEAGE',
                    rootLineageId: { in: scopeLineageIds },
                    OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                  },
                  {
                    testRestrictions: { some: { lineageId: { in: scopeLineageIds } } },
                    OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                  },
                  {
                    scope: 'TEST',
                    rootLineageId: anchor.lineageId,
                    OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                  },
                  ...(anchor.topicId === null
                    ? []
                    : [
                        {
                          scope: 'TOPIC',
                          topicId: anchor.topicId,
                          OR: [
                            { state: 'OPEN' },
                            { state: 'CLOSED', evidenceExpiresAt: { gt: now } },
                          ],
                        },
                      ]),
                ],
              },
              select: { id: true, state: true, evidenceExpiresAt: true },
            }),
          ]);
          if (
            testRestrictions.length === 0 &&
            topicRestrictions.length === 0 &&
            !retainedCases.some((moderationCase) =>
              this.isWithinEvidenceRetention(
                moderationCase.state,
                moderationCase.evidenceExpiresAt,
                now,
              ),
            )
          ) {
            throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_FOUND);
          }
        }
        if (input.afterTestId !== null) {
          const cursorTest = await transaction.learningTest.findUnique({
            where: { id: input.afterTestId },
            select: { id: true, lineageId: true, lineage: { select: { rootId: true } } },
          });
          if (
            cursorTest?.lineage.rootId !== anchor.lineage.rootId ||
            !scopeLineageIds.includes(cursorTest.lineageId)
          ) {
            throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
          }
        }

        const totalTestCount = await transaction.learningTest.count({
          where: { lineageId: { in: scopeLineageIds } },
        });
        const visibilityFilters: Prisma.LearningTestWhereInput[] = [
          {
            visibility: {
              in: [LEARNING_TEST_VISIBILITY.PUBLIC, LEARNING_TEST_VISIBILITY.UNLISTED],
            },
          },
          {
            visibility: null,
            topic: {
              is: {
                visibility: {
                  in: [LEARNING_TEST_VISIBILITY.PUBLIC, LEARNING_TEST_VISIBILITY.UNLISTED],
                },
              },
            },
          },
        ];
        if (hasPrivateReviewAccess) {
          visibilityFilters.push(
            { visibility: LEARNING_TEST_VISIBILITY.PRIVATE },
            {
              visibility: null,
              topic: { is: { visibility: LEARNING_TEST_VISIBILITY.PRIVATE } },
            },
          );
        }

        const page = await transaction.learningTest.findMany({
          where: {
            lineageId: { in: scopeLineageIds },
            publishedAt: { not: null },
            currentVersionId: { not: null },
            OR: visibilityFilters,
            AND: [
              { OR: [{ ownerUserId: null }, { ownerUserId: { not: input.actorUserId } }] },
              ...(input.afterTestId === null ? [] : [{ id: { gt: input.afterTestId } }]),
            ],
          },
          orderBy: { id: 'asc' },
          take: input.first + 1,
          select: {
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
          },
        });
        const hasNextPage = page.length > input.first;
        const candidates = page.slice(0, input.first);
        const candidateIds = candidates.map(({ id }) => id).sort(compareIds);
        const topicIdsToLock = [
          ...new Set(candidates.flatMap((test) => (test.topicId === null ? [] : [test.topicId]))),
        ].sort(compareIds);
        if (topicIdsToLock.length > 0) {
          await transaction.$queryRaw`
            SELECT "id"
            FROM "learning_topics"
            WHERE "id" IN (${Prisma.join(topicIdsToLock)})
            ORDER BY "id"
            FOR SHARE
          `;
        }
        if (candidateIds.length > 0) {
          await transaction.$queryRaw`
            SELECT "id"
            FROM "learning_tests"
            WHERE "id" IN (${Prisma.join(candidateIds)})
            ORDER BY "id"
            FOR SHARE
          `;
        }
        const lockedCandidates =
          candidateIds.length === 0
            ? []
            : await transaction.learningTest.findMany({
                where: { id: { in: candidateIds } },
                select: {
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
                },
              });
        const lockedCandidatesById = new Map(lockedCandidates.map((test) => [test.id, test]));
        const reviewCandidates = candidates.flatMap((candidate) => {
          const currentTest = lockedCandidatesById.get(candidate.id);
          if (currentTest === undefined) return [];
          if (
            currentTest.lineage.rootId !== anchor.lineage.rootId ||
            !scopeLineageIds.includes(currentTest.lineageId) ||
            currentTest.topicId !== candidate.topicId
          ) {
            throw new BadRequestException(LEARNING_ERRORS.INVALID_MODERATION_REVIEW_REQUEST);
          }
          return [currentTest];
        });
        const candidateLineageIds = reviewCandidates.map(({ lineageId }) => lineageId);
        const candidateTopicIds = reviewCandidates.flatMap((test) =>
          test.topicId === null ? [] : [test.topicId],
        );
        const actorCases =
          candidates.length === 0
            ? []
            : await transaction.learningModerationCase.findMany({
                where: {
                  openedByUserId: input.actorUserId,
                  OR: [
                    {
                      scope: 'TEST_LINEAGE',
                      rootLineageId: { in: candidateLineageIds },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    {
                      scope: 'TEST',
                      rootLineageId: { in: candidateLineageIds },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    {
                      testRestrictions: {
                        some: { lineageId: { in: candidateLineageIds }, liftedAt: null },
                      },
                    },
                    {
                      testRestrictions: { some: { lineageId: { in: candidateLineageIds } } },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    ...(candidateTopicIds.length === 0
                      ? []
                      : [
                          {
                            scope: 'TOPIC',
                            topicId: { in: candidateTopicIds },
                            OR: [
                              { state: 'OPEN' },
                              { state: 'CLOSED', evidenceExpiresAt: { gt: now } },
                            ],
                          },
                          {
                            topicRestrictions: {
                              some: { topicId: { in: candidateTopicIds }, liftedAt: null },
                            },
                          },
                        ]),
                  ],
                },
                select: {
                  scope: true,
                  state: true,
                  evidenceExpiresAt: true,
                  rootLineageId: true,
                  topicId: true,
                  testRestrictions: {
                    where: { lineageId: { in: candidateLineageIds } },
                    select: { lineageId: true },
                  },
                  topicRestrictions: {
                    where: { topicId: { in: candidateTopicIds }, liftedAt: null },
                    select: { topicId: true },
                  },
                },
              });
        const restrictions =
          candidateLineageIds.length === 0
            ? []
            : await transaction.learningTestRestriction.findMany({
                where: { lineageId: { in: candidateLineageIds }, liftedAt: null },
                select: { lineageId: true },
              });
        const restrictedLineages = new Set(restrictions.map(({ lineageId }) => lineageId));
        const topicRestrictions =
          candidateTopicIds.length === 0
            ? []
            : await transaction.learningTopicRestriction.findMany({
                where: { topicId: { in: candidateTopicIds }, liftedAt: null },
                select: { topicId: true },
              });
        const restrictedTopics = new Set(topicRestrictions.map(({ topicId }) => topicId));
        const deletedCandidates = reviewCandidates.filter((test) => test.deletedAt !== null);
        const deletedCandidateLineageIds = deletedCandidates.map(({ lineageId }) => lineageId);
        const deletedCandidateTopicIds = deletedCandidates.flatMap((test) =>
          test.topicId === null ? [] : [test.topicId],
        );
        const retentionCases =
          deletedCandidates.length === 0
            ? []
            : await transaction.learningModerationCase.findMany({
                where: {
                  OR: [
                    {
                      scope: 'TEST_LINEAGE',
                      rootLineageId: { in: deletedCandidateLineageIds },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    {
                      testRestrictions: {
                        some: { lineageId: { in: deletedCandidateLineageIds } },
                      },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    {
                      scope: 'TEST',
                      rootLineageId: { in: deletedCandidateLineageIds },
                      OR: [{ state: 'OPEN' }, { state: 'CLOSED', evidenceExpiresAt: { gt: now } }],
                    },
                    ...(deletedCandidateTopicIds.length === 0
                      ? []
                      : [
                          {
                            scope: 'TOPIC',
                            topicId: { in: deletedCandidateTopicIds },
                            OR: [
                              { state: 'OPEN' },
                              { state: 'CLOSED', evidenceExpiresAt: { gt: now } },
                            ],
                          },
                        ]),
                  ],
                },
                select: {
                  scope: true,
                  state: true,
                  evidenceExpiresAt: true,
                  rootLineageId: true,
                  topicId: true,
                  testRestrictions: {
                    where: { lineageId: { in: deletedCandidateLineageIds } },
                    select: { lineageId: true },
                  },
                },
              });
        const eligibleTests = reviewCandidates.filter(
          (test) =>
            test.ownerUserId !== input.actorUserId &&
            test.publishedAt !== null &&
            test.currentVersionId !== null &&
            (test.deletedAt === null ||
              restrictedLineages.has(test.lineageId) ||
              (test.topicId !== null && restrictedTopics.has(test.topicId)) ||
              retentionCases.some(
                (moderationCase) =>
                  this.isWithinEvidenceRetention(
                    moderationCase.state,
                    moderationCase.evidenceExpiresAt,
                    now,
                  ) &&
                  ((moderationCase.scope === 'TEST_LINEAGE' &&
                    moderationCase.testRestrictions.some(
                      (restriction) => restriction.lineageId === test.lineageId,
                    )) ||
                    (moderationCase.scope === 'TEST' &&
                      moderationCase.rootLineageId === test.lineageId) ||
                    (moderationCase.scope === 'TOPIC' && moderationCase.topicId === test.topicId)),
              )) &&
            (test.topic === null ||
              test.topic.deletedAt === null ||
              (test.deletedAt !== null &&
                (restrictedLineages.has(test.lineageId) ||
                  (test.topicId !== null && restrictedTopics.has(test.topicId)) ||
                  retentionCases.some(
                    (moderationCase) =>
                      moderationCase.scope === 'TOPIC' &&
                      moderationCase.topicId === test.topicId &&
                      this.isWithinEvidenceRetention(
                        moderationCase.state,
                        moderationCase.evidenceExpiresAt,
                        now,
                      ),
                  )))) &&
            this.isReviewableVisibility(
              test.visibility,
              test.topic?.visibility,
              hasPrivateReviewAccess,
            ) &&
            !actorCases.some(
              (moderationCase) =>
                (moderationCase.scope === 'TEST' &&
                  moderationCase.rootLineageId === test.lineageId) ||
                moderationCase.testRestrictions.some(
                  (restriction) => restriction.lineageId === test.lineageId,
                ) ||
                (test.topicId !== null &&
                  (moderationCase.topicId === test.topicId ||
                    moderationCase.topicRestrictions.some(
                      (restriction) => restriction.topicId === test.topicId,
                    ))),
            ),
        );
        const testIds = eligibleTests.map(({ id }) => id);
        const currentVersionIds = eligibleTests.flatMap((test) =>
          test.currentVersionId === null ? [] : [test.currentVersionId],
        );
        const versions =
          testIds.length === 0
            ? []
            : await transaction.learningTestVersion.findMany({
                where: { id: { in: currentVersionIds } },
                select: { id: true, testId: true, title: true },
              });
        const versionsById = new Map(versions.map((version) => [version.id, version]));
        const entries: LearningTestLineageImpactEntry[] = eligibleTests.map((test) => {
          const version =
            test.currentVersionId === null ? undefined : versionsById.get(test.currentVersionId);
          if (version === undefined || version.testId !== test.id) {
            throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
          }
          const visibility = this.resolveVisibility(test.visibility, test.topic?.visibility);
          if (
            visibility === null ||
            (visibility === LEARNING_TEST_VISIBILITY.PRIVATE && !hasPrivateReviewAccess)
          ) {
            throw new InternalErrorException(LEARNING_ERRORS.INVALID_STORED_TOPIC_VERSION);
          }
          return {
            testId: test.id,
            title: version.title,
            authorUserId: test.ownerUserId,
            visibility,
            isRestricted:
              restrictedLineages.has(test.lineageId) ||
              (test.topicId !== null && restrictedTopics.has(test.topicId)),
          };
        });

        const occurredAt = new Date();
        await transaction.platformAuditEvent.create({
          data: {
            actorUserId: input.actorUserId,
            actorKey: `user:${input.actorUserId}`,
            action: 'MODERATION_LINEAGE_BLOCK_PREVIEWED',
            targetKind: 'TEST_LINEAGE',
            targetId: anchor.lineage.rootId,
            reason: hasPrivateReviewAccess
              ? (input.reason ?? '').trim()
              : 'PUBLIC_OR_UNLISTED_LINEAGE_IMPACT_PREVIEW',
            requestId: input.requestId,
            occurredAt,
            expiresAt: addYears(occurredAt, 1),
            details: {
              anchorTestId: anchor.id,
              anchorLineageId: anchor.lineageId,
              scopeRevision: root.treeRevision,
              totalTestCount,
              returnedTestCount: entries.length,
              actorRole: role,
            },
          },
        });

        return {
          rootLineageId: anchor.lineage.rootId,
          scopeRevision: root.treeRevision,
          totalTestCount,
          entries,
          hasNextPage,
          endCursor: candidates[candidates.length - 1]?.id ?? null,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  private resolveVisibility(
    testVisibility: string | null,
    topicVisibility: string | null | undefined,
  ): LearningTestVisibility | null {
    const visibility = testVisibility ?? topicVisibility;
    if (
      visibility !== LEARNING_TEST_VISIBILITY.PUBLIC &&
      visibility !== LEARNING_TEST_VISIBILITY.UNLISTED &&
      visibility !== LEARNING_TEST_VISIBILITY.PRIVATE
    ) {
      return null;
    }
    return visibility;
  }

  private isReviewableVisibility(
    testVisibility: string | null,
    topicVisibility: string | null | undefined,
    hasPrivateReviewAccess: boolean,
  ): boolean {
    const visibility = this.resolveVisibility(testVisibility, topicVisibility);
    return (
      visibility === LEARNING_TEST_VISIBILITY.PUBLIC ||
      visibility === LEARNING_TEST_VISIBILITY.UNLISTED ||
      (visibility === LEARNING_TEST_VISIBILITY.PRIVATE && hasPrivateReviewAccess)
    );
  }

  private isWithinEvidenceRetention(
    state: string,
    evidenceExpiresAt: Date | null,
    now: Date,
  ): boolean {
    return (
      state === 'OPEN' ||
      (state === 'CLOSED' && evidenceExpiresAt !== null && evidenceExpiresAt > now)
    );
  }
}

function compareIds(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}
