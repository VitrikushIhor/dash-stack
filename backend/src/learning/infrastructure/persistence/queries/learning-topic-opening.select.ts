import { Prisma } from '@prisma/client';

export const learningTopicOpeningVersionSelect = {
  id: true,
  schemaVersion: true,
  versionNumber: true,
  title: true,
  description: true,
  englishLevel: true,
  materials: true,
  exercises: {
    orderBy: { position: 'asc' },
    select: {
      testId: true,
      position: true,
      testVersion: {
        select: {
          versionNumber: true,
          title: true,
          description: true,
          englishLevel: true,
          test: {
            select: {
              deletedAt: true,
              topicId: true,
              lineage: {
                select: {
                  restrictions: {
                    where: { liftedAt: null },
                    select: { caseId: true },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.LearningTopicVersionSelect;
