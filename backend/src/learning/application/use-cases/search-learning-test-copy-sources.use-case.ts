import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { countTextGraphemes } from '../../domain/documents/count-text-graphemes';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_ENGLISH_LEVELS } from '../../domain/enums/learning-english-level';
import { isPersistableText } from '../validation/is-persistable-text';
import type { LearningTestCopySourceReaderPort } from '../ports/learning-test-copy-source.reader.port';

const searchCommandSchema = z
  .object({
    actorUserId: z.string().min(1),
    search: z.string().default(''),
    englishLevel: z
      .enum([...LEARNING_ENGLISH_LEVELS, 'NONE'])
      .nullable()
      .default(null),
    sort: z.enum(['NEWEST', 'MOST_VIEWED', 'TITLE']).default('NEWEST'),
    page: z.number().int().positive().default(1),
    pageSize: z.number().int().positive().default(20),
  })
  .strict()
  .superRefine((command, context) => {
    if (!isPersistableText(command.search)) {
      context.addIssue({
        code: 'custom',
        path: ['search'],
        message: LEARNING_ERRORS.TEST_COPY_SOURCE_SEARCH_INVALID,
      });
    }
    if (countTextGraphemes(command.search) > 200) {
      context.addIssue({
        code: 'custom',
        path: ['search'],
        message: LEARNING_ERRORS.TEST_COPY_SOURCE_SEARCH_LIMIT_EXCEEDED,
      });
    }
    if (command.pageSize > 50) {
      context.addIssue({
        code: 'custom',
        path: ['pageSize'],
        message: LEARNING_ERRORS.TEST_COPY_SOURCE_PAGE_SIZE_LIMIT_EXCEEDED,
      });
    }
    if (!Number.isSafeInteger((command.page - 1) * command.pageSize)) {
      context.addIssue({
        code: 'custom',
        path: ['page'],
        message: LEARNING_ERRORS.TEST_COPY_SOURCE_PAGE_INVALID,
      });
    }
  });

export type SearchLearningTestCopySourcesCommand = {
  readonly actorUserId: string;
  readonly search?: string;
  readonly englishLevel?: string | null;
  readonly sort?: string;
  readonly page?: number;
  readonly pageSize?: number;
};

function validationError(issue: z.ZodIssue | undefined): string {
  switch (issue?.path[0]) {
    case 'englishLevel':
      return LEARNING_ERRORS.TEST_COPY_SOURCE_FILTER_INVALID;
    case 'sort':
      return LEARNING_ERRORS.TEST_COPY_SOURCE_SORT_INVALID;
    case 'page':
      return LEARNING_ERRORS.TEST_COPY_SOURCE_PAGE_INVALID;
    case 'pageSize':
      return issue.message === LEARNING_ERRORS.TEST_COPY_SOURCE_PAGE_SIZE_LIMIT_EXCEEDED
        ? LEARNING_ERRORS.TEST_COPY_SOURCE_PAGE_SIZE_LIMIT_EXCEEDED
        : LEARNING_ERRORS.TEST_COPY_SOURCE_PAGE_SIZE_INVALID;
    case 'search':
      return issue.message;
    default:
      return LEARNING_ERRORS.TEST_COPY_SOURCE_FILTER_INVALID;
  }
}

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
