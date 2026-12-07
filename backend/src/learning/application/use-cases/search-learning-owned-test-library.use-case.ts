import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { LearningOwnedTestLibraryReaderPort } from '../ports/learning-owned-test-library.reader.port';

const searchCommandSchema = z
  .object({
    actorUserId: z.string().trim().min(1),
    page: z.number().int().positive().default(1),
    pageSize: z.number().int().positive().default(20),
  })
  .strict()
  .superRefine((command, context) => {
    if (command.pageSize > 50) {
      context.addIssue({
        code: 'custom',
        path: ['pageSize'],
        message: LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED,
      });
    }
    if (!Number.isSafeInteger((command.page - 1) * command.pageSize)) {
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

export class SearchLearningOwnedTestLibraryUseCase {
  constructor(private readonly reader: LearningOwnedTestLibraryReaderPort) {}

  async execute(command: SearchLearningOwnedTestLibraryCommand) {
    const parsed = searchCommandSchema.safeParse(command);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const error =
        issue?.path[0] === 'page'
          ? LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_INVALID
          : issue?.path[0] === 'pageSize'
            ? issue.message === LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED
              ? LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED
              : LEARNING_ERRORS.LEARNING_TEST_LIBRARY_PAGE_SIZE_INVALID
            : LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED;
      throw new BadRequestException(error);
    }
    return this.reader.searchOwnedTests(parsed.data);
  }
}
