import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@common/exceptions/domain.exception';
import type { LearningOperationTicketPort } from '../../application/ports/learning-operation-ticket.port';
import type {
  LearningTestResultReaderPort,
  ReadLearningTestResultCommand,
} from '../../application/ports/learning-test-result-reader.port';
import type { SubmittedLearningTestSnapshot } from '../../application/ports/learning-test-submission.repository.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { canOpenLearningTest } from '../../domain/policies/learning-test-opening.policy';
import { parseStoredLearningAttemptEvaluation } from './mappers/learning-attempt.persistence-mapper';
import { toPublishedLearningTestVersionFromPersistence } from './mappers/learning-test-content.persistence-mapper';
import { learningTestOpeningVersionSelect } from './queries/learning-test-opening.select';
import { parseStoredLearningTestPlayerContent } from './mappers/learning-player-content.persistence-mapper';
import { getCurrentTopicExerciseAccess } from './learning-topic-exercise-access.persistence';

@Injectable()
export class PrismaLearningTestResultReader implements LearningTestResultReaderPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: LearningOperationTicketPort,
  ) {}

  async read(command: ReadLearningTestResultCommand): Promise<SubmittedLearningTestSnapshot> {
    const now = new Date();
    return this.prisma.$transaction(
      async (tx) => {
        const reference = await tx.learningAttempt.findUnique({
          where: { id: command.attemptId },
          select: {
            testId: true,
            test: { select: { topicId: true, lineage: { select: { rootId: true } } } },
          },
        });
        if (reference === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
        await tx.$queryRaw`SELECT "id" FROM "learning_test_lineage" WHERE "id" = ${reference.test.lineage.rootId} FOR UPDATE`;
        if (reference.test.topicId !== null) {
          await tx.$queryRaw`SELECT "id" FROM "learning_topics" WHERE "id" = ${reference.test.topicId} FOR UPDATE`;
        }
        await tx.$queryRaw`SELECT "id" FROM "learning_tests" WHERE "id" = ${reference.testId} FOR UPDATE`;

        const attempt = await tx.learningAttempt.findUnique({
          where: { id: command.attemptId },
          select: {
            id: true,
            userId: true,
            principalKind: true,
            guestResultSecretHash: true,
            submittedAt: true,
            expiresAt: true,
            erasedAt: true,
            result: true,
            presentation: true,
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
        if (attempt === null) throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);

        if (attempt.principalKind === 'USER') {
          if (command.actorUserId === undefined || attempt.userId !== command.actorUserId) {
            throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
          }
        } else if (attempt.principalKind === 'GUEST') {
          if (
            command.actorUserId !== undefined ||
            !command.resultCapability ||
            attempt.guestResultSecretHash === null ||
            this.tickets.hashCapability(command.resultCapability) !== attempt.guestResultSecretHash
          ) {
            throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
          }
        } else {
          throw new NotFoundException(LEARNING_ERRORS.NOT_FOUND);
        }
        const accessAllowed =
          attempt.test.topicId === null
            ? canOpenLearningTest(attempt.test, command.actorUserId)
            : (await getCurrentTopicExerciseAccess(tx, attempt.test, command.actorUserId)).allowed;
        if (!accessAllowed) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TEST_NOT_OPENABLE);
        }
        const restriction = await tx.learningTestRestriction.findFirst({
          where: { lineageId: attempt.test.lineageId, liftedAt: null },
          select: { caseId: true },
        });
        if (restriction !== null) throw new ForbiddenException(LEARNING_ERRORS.TEST_IS_RESTRICTED);
        if (attempt.erasedAt !== null || attempt.expiresAt <= now) {
          throw new UnauthorizedException(LEARNING_ERRORS.LEARNING_ATTEMPT_EXPIRED);
        }
        return {
          attemptId: attempt.id,
          resultCapability:
            attempt.principalKind === 'GUEST' ? (command.resultCapability ?? null) : null,
          submittedAt: attempt.submittedAt,
          expiresAt: attempt.expiresAt,
          evaluation: parseStoredLearningAttemptEvaluation(attempt.result),
          playerContent: parseStoredLearningTestPlayerContent(attempt.presentation),
          publishedContent: toPublishedLearningTestVersionFromPersistence(attempt.testVersion)
            .content,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async latest(testId: string, actorUserId: string): Promise<SubmittedLearningTestSnapshot | null> {
    const attempt = await this.prisma.learningAttempt.findFirst({
      where: { testId, userId: actorUserId, erasedAt: null, expiresAt: { gt: new Date() } },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    if (attempt === null) return null;
    return this.read({ attemptId: attempt.id, actorUserId });
  }
}
