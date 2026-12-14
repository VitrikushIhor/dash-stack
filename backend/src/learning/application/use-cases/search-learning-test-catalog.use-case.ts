import { BadRequestException } from '@common/exceptions/domain.exception';
import type {
  LearningTestCatalogPage,
  LearningTestCatalogReaderPort,
} from '../ports/learning-test-catalog.reader.port';
import {
  searchCommandSchema,
  validationError,
} from '../validation/search-learning-test-catalog.schema';
import type { SearchLearningTestCatalogCommand } from '../commands/search-learning-test-catalog.command';

export class SearchLearningTestCatalogUseCase {
  constructor(private readonly reader: LearningTestCatalogReaderPort) {}

  async execute(command: SearchLearningTestCatalogCommand): Promise<LearningTestCatalogPage> {
    const parsed = searchCommandSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(validationError(parsed.error.issues[0]));
    }
    return this.reader.searchTests(parsed.data);
  }
}
