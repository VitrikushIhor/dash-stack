import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ConflictException,
  ForbiddenException,
  InternalErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import type {
  LearningTestSubmissionRepositoryPort,
  SubmitLearningTestCommand,
  SubmittedLearningTestSnapshot,
} from '../../../application/ports/player/learning-test-submission.repository.port';
import type { LearningOperationTicketPort } from '../../../application/ports/learning-operation-ticket.port';
import { evaluateLearningTest } from '../../../application/evaluation/player/evaluate-learning-test';
import { toLearningTestPlayer } from '../../../application/projections/player/to-learning-test-player';
import { LEARNING_ERRORS } from '../../../domain/constant/learning-errors';
import { QUESTION_TYPE } from '../../../domain/enums/question-type';
import {
  isLearningOpeningExpired,
  isLearningOperationReceiptExpired,
  LEARNING_OPERATION_RECEIPT_LIFETIME_MS,
} from '../../../domain/policies/learning-test-opening.policy';
import { toPublishedLearningTestVersionFromPersistence } from '../mappers/learning-test-content.persistence-mapper';
import { parseLearningSubmissionReceiptOutcome } from '../mappers/learning-receipt.persistence-mapper';
import {
  parseStoredLearningAttemptEvaluation,
  toPrismaJson,
} from '../mappers/learning-attempt.persistence-mapper';
import { learningTestOpeningVersionSelect } from '../queries/learning-test-opening.select';
import { parseStoredLearningTestPlayerContent } from '../mappers/learning-player-content.persistence-mapper';
import { canAccessOpenedTest } from '../learning-topic-exercise-access.persistence';
import { ensureActiveLearningPrincipal } from '../learning-active-principal';

export const AUTHENTICATED_RESULT_LIFETIME_MS = 3 * 24 * 60 * 60 * 1000;
const GUEST_RESULT_LIFETIME_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class PrismaLearningTestSubmissionRepository implements LearningTestSubmissionRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: LearningOperationTicketPort,
  ) {}

  async submit(command: SubmitLearningTestCommand): Promise<SubmittedLearningTestSnapshot> {
    const { claims } = command;
    const now = new Date();
    return this.prisma.$transaction(
      async (tx) => {
        await ensureActiveLearningPrincipal(tx, claims, LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
        const reference = await tx.learningOpening.findUnique({
          where: { id: claims.resourceId },
          select: {
            testId: true,
            test: { select: { topicId: true, lineage: { select: { rootId: true } } } },
          },
        });
        if (reference === null)
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);

        await tx.$queryRaw`SELECT "id" FROM "learning_test_lineage" WHERE "id" = ${reference.test.lineage.rootId} FOR UPDATE`;
        if (reference.test.topicId !== null) {
          await tx.$queryRaw`SELECT "id" FROM "learning_topics" WHERE "id" = ${reference.test.topicId} FOR UPDATE`;
        }
        await tx.$queryRaw`SELECT "id" FROM "learning_tests" WHERE "id" = ${reference.testId} FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "learning_test_openings" WHERE "id" = ${claims.resourceId} FOR UPDATE`;

        const opening = await tx.learningOpening.findUnique({
          where: { id: claims.resourceId },
          select: {
            id: true,
            testId: true,
            testVersionId: true,
            userId: true,
            principalKind: true,
            principalKey: true,
            guestSecretHash: true,
            presentationSeed: true,
            expiresAt: true,
            revokedAt: true,
            testVersion: { select: learningTestOpeningVersionSelect },
            test: {
              select: {
                id: true,
                ownerUserId: true,
                lineageId: true,
                visibility: true,
                currentVersionId: true,
                deletedAt: true,
                topicId: true,
              },
            },
          },
        });
        if (opening === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
        if (
          opening.revokedAt !== null ||
          opening.principalKind !== claims.principalKind ||
          (claims.principalKind === 'USER' &&
            (opening.userId !== command.actorUserId ||
              claims.principalId !== command.actorUserId)) ||
          (claims.principalKind === 'GUEST' &&
            (opening.guestSecretHash === null ||
              !command.openingCapability ||
              this.tickets.hashCapability(command.openingCapability) !== opening.guestSecretHash))
        ) {
          throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
        }
        if (!(await canAccessOpenedTest(tx, opening.test, command.actorUserId))) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
        }
        const restriction = await tx.learningTestRestriction.findFirst({
          where: { lineageId: opening.test.lineageId, liftedAt: null },
          select: { caseId: true },
        });
        if (restriction !== null) throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);

        const receipt = await tx.learningReceipt.findUnique({
          where: {
            principalKey_operationName_operationId: {
              principalKey: opening.principalKey,
              operationName: 'SUBMIT_TEST',
              operationId: claims.nonce,
            },
          },
          select: { payloadHash: true, outcome: true, expiresAt: true },
        });
        if (receipt !== null) {
          if (receipt.payloadHash !== claims.payloadHash)
            throw new ConflictException(LEARNING_ERRORS.OPERATION_TICKET_PAYLOAD_CONFLICT);
          if (isLearningOperationReceiptExpired(receipt.expiresAt, now))
            throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_RECEIPT_EXPIRED);
          const { attemptId } = parseLearningSubmissionReceiptOutcome(receipt.outcome);
          const attempt = await tx.learningAttempt.findUnique({
            where: { id: attemptId },
            select: {
              id: true,
              openingId: true,
              submittedAt: true,
              expiresAt: true,
              erasedAt: true,
              guestResultSecretHash: true,
              result: true,
              presentation: true,
            },
          });
          if (
            attempt === null ||
            attempt.openingId !== opening.id ||
            attempt.erasedAt !== null ||
            attempt.expiresAt <= now
          ) {
            throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_ATTEMPT_EXPIRED);
          }
          return this.snapshot(attempt, opening.testVersion, claims);
        }

        if (claims.admissionDeadline <= now.getTime())
          throw new UnauthorizedException(LEARNING_ERRORS.INVALID_OPERATION_TICKET);
        if (isLearningOpeningExpired(opening.expiresAt, now))
          throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_OPENING_EXPIRED);
        const existing = await tx.learningAttempt.findUnique({
          where: { openingId: opening.id },
          select: { id: true },
        });
        if (existing !== null)
          throw new ConflictException(LEARNING_ERRORS.LEARNING_OPENING_ALREADY_SUBMITTED);

        const version = toPublishedLearningTestVersionFromPersistence(opening.testVersion);
        const evaluation = evaluateLearningTest(version.content, command.answers);
        const attemptId = randomUUID();
        const resultCapability =
          claims.principalKind === 'GUEST'
            ? this.tickets.deriveCapability('result', attemptId, claims.nonce, claims.keyVersion)
            : null;
        const expiresAt = new Date(
          now.getTime() +
            (resultCapability === null
              ? AUTHENTICATED_RESULT_LIFETIME_MS
              : GUEST_RESULT_LIFETIME_MS),
        );
        const attempt = await tx.learningAttempt.create({
          data: {
            id: attemptId,
            openingId: opening.id,
            testId: opening.testId,
            testVersionId: opening.testVersionId,
            ...(claims.principalKind === 'USER' ? { userId: command.actorUserId } : {}),
            principalKind: opening.principalKind,
            principalKey: opening.principalKey,
            ...(resultCapability === null
              ? {}
              : { guestResultSecretHash: this.tickets.hashCapability(resultCapability) }),
            answers: command.answers.map((answer) => {
              switch (answer.kind) {
                case QUESTION_TYPE.SINGLE_CHOICE:
                  return {
                    questionId: answer.questionId,
                    kind: answer.kind,
                    selectedOptionId: answer.selectedOptionId,
                  };
                case QUESTION_TYPE.MULTIPLE_CHOICE:
                  return {
                    questionId: answer.questionId,
                    kind: answer.kind,
                    selectedOptionIds: answer.selectedOptionIds,
                  };
                case QUESTION_TYPE.TEXT:
                  return {
                    questionId: answer.questionId,
                    kind: answer.kind,
                    text: answer.text,
                  };
                case QUESTION_TYPE.GAPS:
                  return {
                    questionId: answer.questionId,
                    kind: answer.kind,
                    gaps: answer.gaps,
                  };
                case QUESTION_TYPE.MATCHING:
                  return {
                    questionId: answer.questionId,
                    kind: answer.kind,
                    pairs: answer.pairs,
                  };
                default: {
                  const _unsupported: never = answer;
                  throw new InternalErrorException(LEARNING_ERRORS.INVALID_ANSWER);
                }
              }
            }),
            presentation: toPrismaJson(
              toLearningTestPlayer(version.content, opening.presentationSeed),
            ),
            result: toPrismaJson(evaluation),
            submittedAt: now,
            expiresAt,
          },
          select: {
            id: true,
            openingId: true,
            submittedAt: true,
            expiresAt: true,
            erasedAt: true,
            guestResultSecretHash: true,
            result: true,
            presentation: true,
          },
        });
        await tx.learningReceipt.create({
          data: {
            principalKey: opening.principalKey,
            operationName: 'SUBMIT_TEST',
            operationId: claims.nonce,
            payloadHash: claims.payloadHash,
            outcome: { attemptId: attempt.id },
            createdAt: now,
            expiresAt: new Date(now.getTime() + LEARNING_OPERATION_RECEIPT_LIFETIME_MS),
          },
        });
        return this.snapshot(attempt, opening.testVersion, claims);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  private snapshot(
    attempt: {
      readonly id: string;
      readonly submittedAt: Date;
      readonly expiresAt: Date;
      readonly guestResultSecretHash: string | null;
      readonly result: unknown;
      readonly presentation: unknown;
    },
    storedVersion: unknown,
    claims: SubmitLearningTestCommand['claims'],
  ): SubmittedLearningTestSnapshot {
    const version = toPublishedLearningTestVersionFromPersistence(storedVersion);
    const resultCapability =
      claims.principalKind === 'GUEST'
        ? this.tickets.deriveCapability('result', attempt.id, claims.nonce, claims.keyVersion)
        : null;
    if (
      resultCapability !== null &&
      this.tickets.hashCapability(resultCapability) !== attempt.guestResultSecretHash
    ) {
      throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_ATTEMPT_EXPIRED);
    }
    return {
      attemptId: attempt.id,
      resultCapability,
      submittedAt: attempt.submittedAt,
      expiresAt: attempt.expiresAt,
      evaluation: parseStoredLearningAttemptEvaluation(attempt.result),
      playerContent: parseStoredLearningTestPlayerContent(attempt.presentation),
      publishedContent: version.content,
    };
  }
}
