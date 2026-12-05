import type { Prisma } from '@prisma/client';
import type { PublishedLearningTestContent } from '../../domain/tests/learning-test-content.types';
import {
  learningQuestionMaxPoints,
  learningTestMaxPoints,
} from '../../domain/scoring/learning-test-max-points';

export async function createLearningTestVersion(
  tx: Prisma.TransactionClient,
  input: {
    readonly testId: string;
    readonly versionNumber: number;
    readonly content: PublishedLearningTestContent;
  },
): Promise<{ readonly id: string; readonly versionNumber: number }> {
  const { content } = input;
  return tx.learningTestVersion.create({
    data: {
      testId: input.testId,
      versionNumber: input.versionNumber,
      title: content.title,
      description: content.description,
      schemaVersion: content.schemaVersion,
      scoringVersion: 1,
      maxPoints: learningTestMaxPoints(content),
      groups: {
        create: content.groups.map((group, position) => ({
          groupKey: group.groupId,
          position,
          title: group.title,
          instruction: structuredClone(group.instruction),
          material: structuredClone(group.material),
          questions: {
            create: group.questions.map((question, questionPosition) => ({
              questionKey: question.questionId,
              position: questionPosition,
              kind: question.kind,
              prompt: structuredClone(question.prompt),
              configuration:
                question.kind === 'SINGLE_CHOICE'
                  ? {
                      options: question.options.map((option) => ({
                        optionId: option.optionId,
                        label: structuredClone(option.label),
                      })),
                    }
                  : question.configuration,
              solution: question.solution,
              explanation: structuredClone(question.explanation),
              maxPoints: learningQuestionMaxPoints(question),
            })),
          },
        })),
      },
    },
    select: { id: true, versionNumber: true },
  });
}
