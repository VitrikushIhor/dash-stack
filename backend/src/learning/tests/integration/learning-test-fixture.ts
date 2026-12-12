import { PrismaService } from 'nestjs-prisma';

export interface LearningTestFixtureIds {
  readonly ownerId: string;
  readonly learnerId: string;
  readonly testId: string;
  readonly versionId: string;
}

export async function createLearningTestFixture(
  prisma: PrismaService,
  fixture: LearningTestFixtureIds,
): Promise<void> {
  await prisma.user.createMany({
    data: [
      { id: fixture.ownerId, email: `${fixture.ownerId}@example.test` },
      { id: fixture.learnerId, email: `${fixture.learnerId}@example.test` },
    ],
  });
  await prisma.learningLineage.create({
    data: { id: fixture.testId, rootId: fixture.testId },
  });
  await prisma.learningTest.create({
    data: {
      id: fixture.testId,
      ownerUserId: fixture.ownerId,
      lineageId: fixture.testId,
      visibility: 'PUBLIC',
    },
  });
  await prisma.learningTestVersion.create({
    data: {
      id: fixture.versionId,
      testId: fixture.testId,
      versionNumber: 1,
      scoringVersion: 1,
      maxPoints: 1,
    },
  });
}

export async function deleteLearningTestFixture(
  prisma: PrismaService,
  fixture: LearningTestFixtureIds,
): Promise<void> {
  await prisma.learningAttempt.deleteMany({ where: { testId: fixture.testId } });
  await prisma.learningOpening.deleteMany({ where: { testId: fixture.testId } });
  await prisma.learningTestVersion.deleteMany({ where: { testId: fixture.testId } });
  await prisma.learningTest.deleteMany({ where: { id: fixture.testId } });
  await prisma.learningLineage.deleteMany({ where: { id: fixture.testId } });
  await prisma.user.deleteMany({ where: { id: { in: [fixture.ownerId, fixture.learnerId] } } });
}
