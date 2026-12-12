import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { countTextGraphemes } from '../../domain/documents/count-text-graphemes';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import {
  LEARNING_TOPIC_CATALOG_LEVEL_FILTER,
  LEARNING_TOPIC_CATALOG_LIMITS,
  LEARNING_TOPIC_CATALOG_SORT,
} from '../../domain/topics/learning-topic-catalog-search';
import { isPersistableText } from '../validation/is-persistable-text';
import type {
  LearningTopicCatalogPage,
  LearningTopicCatalogReaderPort,
} from '../ports/learning-topic-catalog.reader.port';

const searchCommandSchema = z
  .object({
    search: z.string().default(''),
    englishLevel: z.enum(LEARNING_TOPIC_CATALOG_LEVEL_FILTER).nullable().default(null),
    sort: z.enum(LEARNING_TOPIC_CATALOG_SORT).default(LEARNING_TOPIC_CATALOG_SORT.NEWEST),
    page: z.number().int().positive().default(LEARNING_TOPIC_CATALOG_LIMITS.FIRST_PAGE),
    pageSize: z.number().int().positive().default(LEARNING_TOPIC_CATALOG_LIMITS.DEFAULT_PAGE_SIZE),
  })
  .strict()
  .superRefine((command, context) => {
    if (!isPersistableText(command.search)) {
      context.addIssue({
        code: 'custom',
        path: ['search'],
        message: LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_SEARCH_INVALID,
      });
    }
    if (countTextGraphemes(command.search) > LEARNING_TOPIC_CATALOG_LIMITS.MAX_SEARCH_GRAPHEMES) {
      context.addIssue({
        code: 'custom',
        path: ['search'],
        message: LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_SEARCH_LIMIT_EXCEEDED,
      });
    }
    if (command.pageSize > LEARNING_TOPIC_CATALOG_LIMITS.MAX_PAGE_SIZE) {
      context.addIssue({
        code: 'custom',
        path: ['pageSize'],
        message: LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_PAGE_SIZE_LIMIT_EXCEEDED,
      });
    }
    if (
      !Number.isSafeInteger(
        (command.page - LEARNING_TOPIC_CATALOG_LIMITS.FIRST_PAGE) * command.pageSize,
      )
    ) {
      context.addIssue({
        code: 'custom',
        path: ['page'],
        message: LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_PAGE_INVALID,
      });
    }
  });

export type SearchLearningTopicCatalogCommand = {
  readonly search?: string;
  readonly englishLevel?: string | null;
  readonly sort?: string;
  readonly page?: number;
  readonly pageSize?: number;
};

function pageSizeError(message: string): string {
  return message === LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_PAGE_SIZE_LIMIT_EXCEEDED
    ? LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_PAGE_SIZE_LIMIT_EXCEEDED
    : LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_PAGE_SIZE_INVALID;
}

function validationError(issue: z.ZodIssue | undefined): string {
  switch (issue?.path[0]) {
    case 'englishLevel':
      return LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_FILTER_INVALID;
    case 'sort':
      return LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_SORT_INVALID;
    case 'page':
      return LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_PAGE_INVALID;
    case 'pageSize':
      return pageSizeError(issue.message);
    case 'search':
      return issue.message;
    default:
      return LEARNING_ERRORS.LEARNING_TOPIC_CATALOG_FILTER_INVALID;
  }
}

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
