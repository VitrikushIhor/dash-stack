import type { SubmittedLearningTestSnapshot } from '../../ports/player/learning-test-submission.repository.port';

export function toLearningTestResult(snapshot: SubmittedLearningTestSnapshot) {
  const explanations = new Map(
    snapshot.publishedContent.groups.flatMap((group) =>
      group.questions.map((question) => [question.questionId, question.explanation] as const),
    ),
  );
  return {
    attemptId: snapshot.attemptId,
    resultCapability: snapshot.resultCapability,
    submittedAt: snapshot.submittedAt,
    expiresAt: snapshot.expiresAt,
    content: snapshot.playerContent,
    score: snapshot.evaluation.score,
    questions: snapshot.evaluation.questions.map((question) => ({
      ...question,
      explanation: explanations.get(question.questionId) ?? null,
    })),
  };
}

export type LearningTestResult = ReturnType<typeof toLearningTestResult>;
