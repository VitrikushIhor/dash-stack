import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import type { LearningOwnedTopicLibraryReaderPort } from '../ports/learning-owned-topic-library.reader.port';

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
        message: LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED,
      });
    }
    if (!Number.isSafeInteger((command.page - 1) * command.pageSize)) {
      context.addIssue({
        code: 'custom',
        path: ['page'],
        message: LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_INVALID,
      });
    }
  });

export type SearchLearningOwnedTopicLibraryCommand = {
  readonly actorUserId: string;
  readonly page?: number;
  readonly pageSize?: number;
};

export class SearchLearningOwnedTopicLibraryUseCase {
  constructor(private readonly reader: LearningOwnedTopicLibraryReaderPort) {}

  async execute(command: SearchLearningOwnedTopicLibraryCommand) {
    const parsed = searchCommandSchema.safeParse(command);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const error =
        issue?.path[0] === 'page'
          ? LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_INVALID
          : issue?.path[0] === 'pageSize'
            ? issue.message === LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED
              ? LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED
              : LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_SIZE_INVALID
            : LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED;
      throw new BadRequestException(error);
    }
    return this.reader.searchOwnedTopics(parsed.data);
  }
}
