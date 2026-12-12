import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TEST_LIBRARY_LIMITS } from '../../domain/tests/learning-test-library';
import type {
  LearningOwnedTestLibraryPage,
  LearningOwnedTestLibraryReaderPort,
} from '../ports/learning-owned-test-library.reader.port';

const searchCommandSchema = z
  .object({
    actorUserId: z.string().trim().min(1),
    page: z.number().int().positive().default(LEARNING_TEST_LIBRARY_LIMITS.FIRST_PAGE),
    pageSize: z.number().int().positive().default(LEARNING_TEST_LIBRARY_LIMITS.DEFAULT_PAGE_SIZE),
  })
  .strict()
  .superRefine((command, context) => {
    if (command.pageSize > LEARNING_TEST_LIBRARY_LIMITS.MAX_PAGE_SIZE) {
      context.addIssue({
        code: 'custom',
        path: ['pageSize'],
        message: LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED,
      });
    }
    if (
      !Number.isSafeInteger(
        (command.page - LEARNING_TEST_LIBRARY_LIMITS.FIRST_PAGE) * command.pageSize,
      )
    ) {
      context.addIssue({
        code: 'custom',
        path: ['page'],
        message: LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_INVALID,
      });
    }
  });

export type SearchLearningOwnedTestLibraryCommand = {
  readonly actorUserId: string;
  readonly page?: number;
  readonly pageSize?: number;
};

function validationError(issue: z.ZodIssue | undefined): string {
  switch (issue?.path[0]) {
    case 'page':
      return LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_INVALID;
    case 'pageSize':
      return issue.message === LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED
        ? LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED
        : LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_SIZE_INVALID;
    default:
      return LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED;
  }
}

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
