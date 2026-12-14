import type { LearningEnglishLevel } from '../../../domain/enums/learning-english-level';
import type { LearningTestVisibility } from '../../../domain/enums/learning-test-visibility';

export type LearningOwnedTopicLibrarySearch = {
  readonly actorUserId: string;
  readonly page: number;
  readonly pageSize: number;
};

export type LearningOwnedTopicLibraryItem = {
  readonly topicId: string;
  readonly title: string;
  readonly description: string;
  readonly englishLevel: LearningEnglishLevel | null;
  readonly visibility: LearningTestVisibility;
  readonly publishedAt: Date | null;
  readonly updatedAt: Date;
  readonly pageOpenCount: number;
};

export type LearningOwnedTopicLibraryPage = {
  readonly items: readonly LearningOwnedTopicLibraryItem[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
};

export interface LearningOwnedTopicLibraryReaderPort {
  searchOwnedTopics(input: LearningOwnedTopicLibrarySearch): Promise<LearningOwnedTopicLibraryPage>;
}
