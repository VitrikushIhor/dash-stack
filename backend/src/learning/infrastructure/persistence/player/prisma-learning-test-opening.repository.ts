import { parseLearningOpeningReceiptOutcome } from '../mappers/learning-receipt.persistence-mapper';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import { PrismaService } from 'nestjs-prisma';
import type { OpenLearningTestCommand } from '../../../application/commands/player/open-learning-test.command';
import type {
  LearningTestOpeningRepositoryPort,
  LearningTestOpeningSnapshot,
} from '../../../application/ports/player/learning-test-opening.repository.port';
import {
  LEARNING_OPERATION_NAME,
  LEARNING_OPERATION_PRINCIPAL_KIND,
  type LearningOperationTicketClaims,
  type LearningOperationTicketPort,
} from '../../../application/ports/learning-operation-ticket.port';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { toLearningSourceAttribution } from '../../../domain/tests/learning-source-attribution';
import { toPublishedLearningTestVersionFromPersistence } from '../mappers/learning-test-content.persistence-mapper';
import {
  LEARNING_OPENING_LIFETIME_MS,
  LEARNING_OPERATION_RECEIPT_LIFETIME_MS,
  canOpenLearningTest,
  isLearningOpeningExpired,
  isLearningOperationReceiptExpired,
  shouldCountLearningTestOpening,
} from '../../../domain/policies/learning-test-opening.policy';
import {
  createLearningOpeningId,
  createLearningPresentationSeed,
  createLearningPrincipalKey,
} from '../../security/learning-opening-identity';
import {
  learningOpeningWithVersionSelect,
  learningTestOpeningVersionSelect,
} from '../queries/learning-test-opening.select';
import { openableTopicExerciseVersionId } from '../learning-topic-exercise-access.persistence';
import { ensureActiveLearningPrincipal } from '../learning-active-principal';

// The lineage root test's owner is credited as the source author of every copy.
const sourceAuthorSelect = {
  test: {
    select: {
      owner: { select: { firstName: true, lastName: true, avatar: true, deletedAt: true } },
    },
  },
} as const;

@Injectable()
export class PrismaLearningTestOpeningRepository implements LearningTestOpeningRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ticketService: LearningOperationTicketPort,
  ) {}

  async openPublishedTest(command: OpenLearningTestCommand): Promise<LearningTestOpeningSnapshot> {
    const { claims } = command;
    const expectedOperation =
      command.topicId === undefined
        ? LEARNING_OPERATION_NAME.OPEN_TEST
        : LEARNING_OPERATION_NAME.OPEN_TOPIC_EXERCISE;
    if (claims.operationName !== expectedOperation) {
      throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
    }
    const now = new Date();
    const principalKey = createLearningPrincipalKey(claims.principalKind, claims.principalId);

    return this.prisma.$transaction(
      async (tx) => {
        if (isForeignUserPrincipal(claims, command.actorUserId)) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
        }
        await ensureActiveLearningPrincipal(tx, claims, LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);

        const reference = await tx.learningTest.findUnique({
          where: { id: claims.resourceId },
          select: { topicId: true, lineage: { select: { rootId: true } } },
        });
        if (reference === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
        }

        await tx.$queryRaw`
          SELECT "id"
          FROM "learning_test_lineage"
          WHERE "id" = ${reference.lineage.rootId}
          FOR UPDATE
        `;
        if (reference.topicId !== null) {
          await tx.$queryRaw`
            SELECT "id"
            FROM "learning_topics"
            WHERE "id" = ${reference.topicId}
            FOR UPDATE
          `;
        }
        await tx.$queryRaw`
        SELECT "id"
        FROM "learning_tests"
        WHERE "id" = ${claims.resourceId}
        FOR UPDATE
      `;

        const test = await tx.learningTest.findUnique({
          where: { id: claims.resourceId },
          select: {
            ownerUserId: true,
            lineageId: true,
            visibility: true,
            currentVersionId: true,
            deletedAt: true,
            topicId: true,
            lineage: { select: { rootId: true, root: { select: sourceAuthorSelect } } },
          },
        });
        if (test === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
        }

        let topicExerciseVersionId: string | null = null;
        if (command.topicId !== undefined) {
          topicExerciseVersionId = await openableTopicExerciseVersionId(
            tx,
            { ...test, id: claims.resourceId },
            command.topicId,
            command.actorUserId,
          );
        } else if (!canOpenLearningTest(test, command.actorUserId)) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
        }

        const restriction = await tx.learningTestRestriction.findFirst({
          where: { lineageId: test.lineageId, liftedAt: null },
          select: { caseId: true },
        });
        if (restriction !== null) {
          throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
        }
        const sourceAttribution = toLearningSourceAttribution(
          test.lineage.root.test?.owner ?? null,
        );

        const receipt = await tx.learningReceipt.findUnique({
          where: {
            principalKey_operationName_operationId: {
              principalKey,
              operationName: claims.operationName,
              operationId: claims.nonce,
            },
          },
          select: { payloadHash: true, outcome: true, expiresAt: true },
        });

        if (receipt !== null) {
          const opening = await replayedOpening(tx, receipt, claims, principalKey, now);
          return this.toOpeningSnapshot(opening, claims, now, sourceAttribution);
        }

        if (claims.admissionDeadline <= now.getTime()) {
          throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
        }

        const version = await tx.learningTestVersion.findFirst({
          where: {
            id: topicExerciseVersionId ?? test.currentVersionId,
            testId: claims.resourceId,
          },
          select: learningTestOpeningVersionSelect,
        });
        const versionData = toPublishedLearningTestVersionFromPersistence(version);
        const openingId = createLearningOpeningId();
        const openingExpiresAt = new Date(now.getTime() + LEARNING_OPENING_LIFETIME_MS);
        const openingCapability =
          claims.principalKind === 'GUEST'
            ? this.ticketService.deriveCapability(
                'opening',
                openingId,
                claims.nonce,
                claims.keyVersion,
              )
            : null;

        const presentationSeed = createLearningPresentationSeed();
        const opening = await tx.learningOpening.create({
          data: {
            id: openingId,
            testId: claims.resourceId,
            testVersionId: versionData.id,
            ...(claims.principalKind === 'USER' ? { userId: claims.principalId } : {}),
            principalKind: claims.principalKind,
            principalKey,
            ...(openingCapability === null
              ? {}
              : { guestSecretHash: this.ticketService.hashCapability(openingCapability) }),
            presentationSeed,
            createdAt: now,
            expiresAt: openingExpiresAt,
          },
          select: { id: true },
        });

        await tx.learningReceipt.create({
          data: {
            principalKey,
            operationName: claims.operationName,
            operationId: claims.nonce,
            payloadHash: claims.payloadHash,
            outcome: { openingId: opening.id },
            createdAt: now,
            expiresAt: new Date(now.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
          },
        });

        const isAuthorPreview =
          command.actorUserId !== undefined && command.actorUserId === test.ownerUserId;
        if (
          shouldCountLearningTestOpening({
            isAuthorPreview,
            excludeFromViewCount: command.excludeFromViewCount,
          })
        ) {
          await tx.$executeRaw`
            UPDATE "learning_tests"
            SET "page_open_count" = "page_open_count" + 1
            WHERE "id" = ${claims.resourceId}
          `;
        }

        return {
          openingId: opening.id,
          openingCapability,
          expiresAt: openingExpiresAt,
          presentationSeed,
          publishedContent: versionData.content,
          sourceAttribution,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  private toOpeningSnapshot(
    opening: {
      readonly id: string;
      readonly guestSecretHash: string | null;
      readonly presentationSeed: string;
      readonly expiresAt: Date;
      readonly testVersion: unknown;
    },
    claims: OpenLearningTestCommand['claims'],
    now: Date,
    sourceAttribution: LearningTestOpeningSnapshot['sourceAttribution'],
  ): LearningTestOpeningSnapshot {
    const version = toPublishedLearningTestVersionFromPersistence(opening.testVersion);
    const capability =
      claims.principalKind === 'GUEST'
        ? this.ticketService.deriveCapability(
            'opening',
            opening.id,
            claims.nonce,
            claims.keyVersion,
          )
        : null;
    if (
      (capability === null && opening.guestSecretHash !== null) ||
      (capability !== null &&
        this.ticketService.hashCapability(capability) !== opening.guestSecretHash) ||
      isLearningOpeningExpired(opening.expiresAt, now)
    ) {
      throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_OPENING_EXPIRED);
    }
    return {
      openingId: opening.id,
      openingCapability: capability,
      expiresAt: opening.expiresAt,
      presentationSeed: opening.presentationSeed,
      publishedContent: version.content,
      sourceAttribution,
    };
  }
}

function isForeignUserPrincipal(
  claims: Pick<LearningOperationTicketClaims, 'principalKind' | 'principalId'>,
  actorUserId: string | undefined,
): boolean {
  return (
    claims.principalKind === LEARNING_OPERATION_PRINCIPAL_KIND.USER &&
    claims.principalId !== actorUserId
  );
}

type StoredOpeningReceipt = {
  readonly payloadHash: string;
  readonly outcome: Prisma.JsonValue;
  readonly expiresAt: Date;
};

async function replayedOpening(
  tx: Prisma.TransactionClient,
  receipt: StoredOpeningReceipt,
  claims: LearningOperationTicketClaims,
  principalKey: string,
  now: Date,
) {
  if (receipt.payloadHash !== claims.payloadHash) {
    throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
  }
  if (isLearningOperationReceiptExpired(receipt.expiresAt, now)) {
    throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
  }
  const outcome = parseLearningOpeningReceiptOutcome(receipt.outcome);
  const opening = await tx.learningOpening.findUnique({
    where: { id: outcome.openingId },
    select: learningOpeningWithVersionSelect,
  });
  if (opening === null || !isReplayableOpening(opening, claims, principalKey, now)) {
    throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_OPENING_EXPIRED);
  }
  return opening;
}

function isReplayableOpening(
  opening: {
    readonly testId: string;
    readonly principalKind: string;
    readonly principalKey: string;
    readonly revokedAt: Date | null;
    readonly expiresAt: Date;
  },
  claims: LearningOperationTicketClaims,
  principalKey: string,
  now: Date,
): boolean {
  return [
    opening.testId === claims.resourceId,
    opening.principalKind === claims.principalKind,
    opening.principalKey === principalKey,
    opening.revokedAt === null,
    !isLearningOpeningExpired(opening.expiresAt, now),
  ].every(Boolean);
}
