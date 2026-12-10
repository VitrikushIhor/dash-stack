import { Prisma } from '@prisma/client';

export const learningTestOpeningVersionSelect = {
  id: true,
  schemaVersion: true,
  title: true,
  description: true,
  groups: {
    orderBy: { position: 'asc' },
    select: {
      groupKey: true,
      title: true,
      instruction: true,
      material: true,
      questions: {
        orderBy: { position: 'asc' },
        select: {
          questionKey: true,
          kind: true,
          prompt: true,
          configuration: true,
          solution: true,
          explanation: true,
        },
      },
    },
  },
} satisfies Prisma.LearningTestVersionSelect;

export const learningOpeningWithVersionSelect = {
  id: true,
  testId: true,
  principalKind: true,
  principalKey: true,
  guestSecretHash: true,
  presentationSeed: true,
  expiresAt: true,
  revokedAt: true,
  testVersion: { select: learningTestOpeningVersionSelect },
} satisfies Prisma.LearningOpeningSelect;
