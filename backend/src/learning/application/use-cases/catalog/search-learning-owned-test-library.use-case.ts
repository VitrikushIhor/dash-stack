import { BadRequestException } from '@common/exceptions/domain.exception';
import type {
  LearningOwnedTestLibraryPage,
  LearningOwnedTestLibraryReaderPort,
} from '../../ports/catalog/learning-owned-test-library.reader.port';
import {
  searchCommandSchema,
  validationError,
} from '../../validation/catalog/search-learning-owned-test-library.schema';
import type { SearchLearningOwnedTestLibraryCommand } from '../../commands/catalog/search-learning-owned-test-library.command';

export class SearchLearningOwnedTestLibraryUseCase {
  constructor(private readonly reader: LearningOwnedTestLibraryReaderPort) {}

  async execute(
    command: SearchLearningOwnedTestLibraryCommand,
  ): Promise<LearningOwnedTestLibraryPage> {
    const parsed = searchCommandSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(validationError(parsed.error.issues[0]));
    }
    return this.reader.searchOwnedTests(parsed.data);
  }
}
