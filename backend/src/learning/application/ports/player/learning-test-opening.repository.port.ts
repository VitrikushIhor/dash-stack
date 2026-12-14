import type { OpenLearningTestCommand } from '../../commands/player/open-learning-test.command';
import type { PublishedLearningTestContent } from '../../../domain/tests/learning-test-content.types';
import type { LearningSourceAttribution } from '../../../domain/tests/learning-source-attribution';

export type LearningTestOpeningSnapshot = {
  readonly openingId: string;
  readonly openingCapability: string | null;
  readonly expiresAt: Date;
  readonly presentationSeed: string;
  readonly publishedContent: PublishedLearningTestContent;
  readonly sourceAttribution: LearningSourceAttribution;
};

export interface LearningTestOpeningRepositoryPort {
  openPublishedTest(command: OpenLearningTestCommand): Promise<LearningTestOpeningSnapshot>;
}
