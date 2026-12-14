import type { SubmittedLearningTestSnapshot } from './learning-test-submission.repository.port';

export type ReadLearningTestResultCommand = {
  readonly attemptId: string;
  readonly actorUserId?: string;
  readonly resultCapability?: string;
};

export interface LearningTestResultReaderPort {
  read(command: ReadLearningTestResultCommand): Promise<SubmittedLearningTestSnapshot>;
  latest(testId: string, actorUserId: string): Promise<SubmittedLearningTestSnapshot | null>;
}
