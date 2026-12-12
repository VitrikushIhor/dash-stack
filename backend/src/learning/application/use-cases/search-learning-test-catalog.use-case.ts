import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { countTextGraphemes } from '../../domain/documents/count-text-graphemes';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_TEST_CATALOG_LEVEL_FILTER,
  LEARNING_TEST_CATALOG_LIMITS,
  LEARNING_TEST_CATALOG_SORT,
} from '../../domain/tests/learning-test-catalog-search';
import { isPersistableText } from '../validation/is-persistable-text';
import type {
  LearningTestCatalogPage,
  LearningTestCatalogReaderPort,
} from '../ports/learning-test-catalog.reader.port';

const searchCommandSchema = z
  .object({
    search: z.string().default(''),
    englishLevel: z.enum(LEARNING_TEST_CATALOG_LEVEL_FILTER).nullable().default(null),
    sort: z.enum(LEARNING_TEST_CATALOG_SORT).default(LEARNING_TEST_CATALOG_SORT.NEWEST),
    page: z.number().int().positive().default(LEARNING_TEST_CATALOG_LIMITS.FIRST_PAGE),
    pageSize: z.number().int().positive().default(LEARNING_TEST_CATALOG_LIMITS.DEFAULT_PAGE_SIZE),
  })
  .strict()
  .superRefine((command, context) => {
    if (!isPersistableText(command.search)) {
      context.addIssue({
        code: 'custom',
        path: ['search'],
        message: LEARNING_ERRORS.LEARNING_TEST_CATALOG_SEARCH_INVALID,
      });
    }
    if (countTextGraphemes(command.search) > LEARNING_TEST_CATALOG_LIMITS.MAX_SEARCH_GRAPHEMES) {
      context.addIssue({
        code: 'custom',
        path: ['search'],
        message: LEARNING_ERRORS.LEARNING_TEST_CATALOG_SEARCH_LIMIT_EXCEEDED,
      });
    }
    if (command.pageSize > LEARNING_TEST_CATALOG_LIMITS.MAX_PAGE_SIZE) {
      context.addIssue({
        code: 'custom',
        path: ['pageSize'],
        message: LEARNING_ERRORS.LEARNING_TEST_CATALOG_PAGE_SIZE_LIMIT_EXCEEDED,
      });
    }
    if (
      !Number.isSafeInteger(
        (command.page - LEARNING_TEST_CATALOG_LIMITS.FIRST_PAGE) * command.pageSize,
      )
    ) {
      context.addIssue({
        code: 'custom',
        path: ['page'],
        message: LEARNING_ERRORS.LEARNING_TEST_CATALOG_PAGE_INVALID,
      });
    }
  });

export type SearchLearningTestCatalogCommand = {
  readonly search?: string;
  readonly englishLevel?: string | null;
  readonly sort?: string;
  readonly page?: number;
  readonly pageSize?: number;
};

function pageSizeError(message: string): string {
  return message === LEARNING_ERRORS.LEARNING_TEST_CATALOG_PAGE_SIZE_LIMIT_EXCEEDED
    ? LEARNING_ERRORS.LEARNING_TEST_CATALOG_PAGE_SIZE_LIMIT_EXCEEDED
    : LEARNING_ERRORS.LEARNING_TEST_CATALOG_PAGE_SIZE_INVALID;
}

function validationError(issue: z.ZodIssue | undefined): string {
  switch (issue?.path[0]) {
    case 'englishLevel':
      return LEARNING_ERRORS.LEARNING_TEST_CATALOG_FILTER_INVALID;
    case 'sort':
      return LEARNING_ERRORS.LEARNING_TEST_CATALOG_SORT_INVALID;
    case 'page':
      return LEARNING_ERRORS.LEARNING_TEST_CATALOG_PAGE_INVALID;
    case 'pageSize':
      return pageSizeError(issue.message);
    case 'search':
      return issue.message;
    default:
      return LEARNING_ERRORS.LEARNING_TEST_CATALOG_FILTER_INVALID;
  }
}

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
