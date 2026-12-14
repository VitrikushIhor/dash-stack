import { BadRequestException } from '@common/exceptions/domain.exception';
import type { LearningTestCopySourceReaderPort } from '../ports/learning-test-copy-source.reader.port';
import {
  searchCommandSchema,
  validationError,
} from '../validation/search-learning-test-copy-sources.schema';
import type { SearchLearningTestCopySourcesCommand } from '../commands/search-learning-test-copy-sources.command';

export class SearchLearningTestCopySourcesUseCase {
  constructor(private readonly reader: LearningTestCopySourceReaderPort) {}

  async execute(command: SearchLearningTestCopySourcesCommand) {
    const parsed = searchCommandSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(validationError(parsed.error.issues[0]));
    }
    return this.reader.searchCopySources(parsed.data);
  }
}
