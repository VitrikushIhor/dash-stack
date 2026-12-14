import { BadRequestException } from '@common/exceptions/domain.exception';
import type {
  LearningOwnedTopicLibraryPage,
  LearningOwnedTopicLibraryReaderPort,
} from '../../ports/catalog/learning-owned-topic-library.reader.port';
import {
  searchCommandSchema,
  validationError,
} from '../../validation/catalog/search-learning-owned-topic-library.schema';
import type { SearchLearningOwnedTopicLibraryCommand } from '../../commands/catalog/search-learning-owned-topic-library.command';

export class SearchLearningOwnedTopicLibraryUseCase {
  constructor(private readonly reader: LearningOwnedTopicLibraryReaderPort) {}

  async execute(
    command: SearchLearningOwnedTopicLibraryCommand,
  ): Promise<LearningOwnedTopicLibraryPage> {
    const parsed = searchCommandSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(validationError(parsed.error.issues[0]));
    }
    return this.reader.searchOwnedTopics(parsed.data);
  }
}
