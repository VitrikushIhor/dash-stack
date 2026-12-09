import type { LearningEnglishLevel } from '../../domain/enums/learning-english-level';

export type LearningTopicVisibility = 'PRIVATE' | 'PUBLIC' | 'UNLISTED';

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
  readonly visibility: LearningTopicVisibility;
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
