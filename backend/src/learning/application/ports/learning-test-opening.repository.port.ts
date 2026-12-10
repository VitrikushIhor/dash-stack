import type { OpenLearningTestCommand } from '../commands/open-learning-test.command';
import type { PublishedLearningTestContent } from '../../domain/tests/learning-test-content.types';

export type LearningTestOpeningSnapshot = {
  readonly openingId: string;
  readonly openingCapability: string | null;
  readonly expiresAt: Date;
  readonly presentationSeed: string;
  readonly publishedContent: PublishedLearningTestContent;
};

export interface LearningTestOpeningRepositoryPort {
  openPublishedTest(command: OpenLearningTestCommand): Promise<LearningTestOpeningSnapshot>;
}
