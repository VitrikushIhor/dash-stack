import { BadRequestException } from '@common/exceptions/domain.exception';
import type {
  LearningTopicCatalogPage,
  LearningTopicCatalogReaderPort,
} from '../../ports/catalog/learning-topic-catalog.reader.port';
import {
  searchCommandSchema,
  validationError,
} from '../../validation/catalog/search-learning-topic-catalog.schema';
import type { SearchLearningTopicCatalogCommand } from '../../commands/catalog/search-learning-topic-catalog.command';

export class SearchLearningTopicCatalogUseCase {
  constructor(private readonly reader: LearningTopicCatalogReaderPort) {}

  async execute(command: SearchLearningTopicCatalogCommand): Promise<LearningTopicCatalogPage> {
    const parsed = searchCommandSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(validationError(parsed.error.issues[0]));
    }
    return this.reader.searchTopics(parsed.data);
  }
}
