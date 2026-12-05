import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'nestjs-prisma';
import { ForbiddenException, NotFoundException } from '@common/exceptions/domain.exception';
import type { LearningTopicDraftView } from '../../application/dto/learning-topic-draft-view';
import type { LearningTopicDraftReaderPort } from '../../application/ports/learning-topic-draft-reader.port';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { parseLearningTopicDraft } from '../../application/validation/learning-topic-draft.schema';

@Injectable()
export class PrismaLearningTopicDraftReader implements LearningTopicDraftReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async getOwnedDraft(input: {
    readonly topicId: string;
    readonly actorUserId: string;
  }): Promise<LearningTopicDraftView> {
    return this.prisma.$transaction(
      async (tx) => {
        const topic = await tx.learningTopic.findUnique({
          where: { id: input.topicId },
          select: {
            ownerUserId: true,
            deletedAt: true,
            accessRevision: true,
            currentVersionId: true,
          },
        });
        if (topic === null || topic.deletedAt !== null || topic.ownerUserId !== input.actorUserId) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
        }

        const restriction = await tx.learningTopicRestriction.findFirst({
          where: { topicId: input.topicId, liftedAt: null },
          select: { caseId: true },
        });
        if (restriction !== null) {
          throw new ForbiddenException(LEARNING_ERRORS.TOPIC_IS_RESTRICTED);
        }

        const draft = await tx.learningTopicDraft.findUnique({
          where: { topicId: input.topicId },
          select: {
            revision: true,
            schemaVersion: true,
            title: true,
            description: true,
            englishLevel: true,
            materials: true,
            exercises: {
              orderBy: { position: 'asc' },
              select: { testId: true, position: true },
            },
          },
        });
        if (draft === null) {
          throw new NotFoundException(LEARNING_ERRORS.LEARNING_TOPIC_DRAFT_NOT_FOUND);
        }

        const content = parseLearningTopicDraft({
          schemaVersion: draft.schemaVersion,
          title: draft.title,
          description: draft.description,
          englishLevel: draft.englishLevel,
          materials: draft.materials,
        });

        const publishedExercises = topic.currentVersionId
          ? await tx.learningTopicVersionExercise.findMany({
              where: { topicVersionId: topic.currentVersionId },
              orderBy: { position: 'asc' },
              select: { testId: true, position: true },
            })
          : [];
        const draftPositions = new Map(
          draft.exercises.map((exercise) => [exercise.testId, exercise.position]),
        );
        const publishedPositions = new Map(
          publishedExercises.map((exercise) => [exercise.testId, exercise.position]),
        );
        const testIds = [...new Set([...draftPositions.keys(), ...publishedPositions.keys()])];
        const tests =
          testIds.length === 0
            ? []
            : await tx.learningTest.findMany({
                where: { id: { in: testIds } },
                select: { id: true, lineageId: true, deletedAt: true },
              });
        const restrictions =
          tests.length === 0
            ? []
            : await tx.learningTestRestriction.findMany({
                where: {
                  lineageId: { in: tests.map((test) => test.lineageId) },
                  liftedAt: null,
                },
                select: { lineageId: true },
              });
        const restrictedLineages = new Set(
          restrictions.map((restriction) => restriction.lineageId),
        );
        const testsWithReadableContent = tests.filter(
          (test) => test.deletedAt === null && !restrictedLineages.has(test.lineageId),
        );
        const testDrafts =
          testsWithReadableContent.length === 0
            ? []
            : await tx.learningTestDraft.findMany({
                where: { testId: { in: testsWithReadableContent.map((test) => test.id) } },
                select: { testId: true, title: true },
              });
        const titles = new Map(testDrafts.map((testDraft) => [testDraft.testId, testDraft.title]));
        const testsById = new Map(tests.map((test) => [test.id, test]));
        const exercises = testIds.flatMap((testId) => {
          const test = testsById.get(testId);
          if (test === undefined) return [];
          const restricted = restrictedLineages.has(test.lineageId);
          const deleted = test.deletedAt !== null;
          return [
            {
              testId,
              title: restricted || deleted ? null : (titles.get(testId) ?? null),
              draftPosition: draftPositions.get(testId) ?? null,
              publishedPosition: publishedPositions.get(testId) ?? null,
              status: restricted
                ? ('RESTRICTED' as const)
                : deleted
                  ? ('DELETED' as const)
                  : ('AVAILABLE' as const),
            },
          ];
        });

        return {
          topicId: input.topicId,
          revision: draft.revision,
          accessRevision: topic.accessRevision,
          content,
          exercises,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
