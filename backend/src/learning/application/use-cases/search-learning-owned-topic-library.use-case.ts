import { BadRequestException } from '@common/exceptions/domain.exception';
import { z } from 'zod';
import { LEARNING_ERRORS } from '../../domain/constant/learning-errors';
import { LEARNING_TOPIC_LIBRARY_LIMITS } from '../../domain/topics/learning-topic-library';
import type {
  LearningOwnedTopicLibraryPage,
  LearningOwnedTopicLibraryReaderPort,
} from '../ports/learning-owned-topic-library.reader.port';

const searchCommandSchema = z
  .object({
    actorUserId: z.string().trim().min(1),
    page: z.number().int().positive().default(LEARNING_TOPIC_LIBRARY_LIMITS.FIRST_PAGE),
    pageSize: z.number().int().positive().default(LEARNING_TOPIC_LIBRARY_LIMITS.DEFAULT_PAGE_SIZE),
  })
  .strict()
  .superRefine((command, context) => {
    if (command.pageSize > LEARNING_TOPIC_LIBRARY_LIMITS.MAX_PAGE_SIZE) {
      context.addIssue({
        code: 'custom',
        path: ['pageSize'],
        message: LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED,
      });
    }
    if (
      !Number.isSafeInteger(
        (command.page - LEARNING_TOPIC_LIBRARY_LIMITS.FIRST_PAGE) * command.pageSize,
      )
    ) {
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

function validationError(issue: z.ZodIssue | undefined): string {
  switch (issue?.path[0]) {
    case 'page':
      return LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_INVALID;
    case 'pageSize':
      return issue.message === LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED
        ? LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_SIZE_LIMIT_EXCEEDED
        : LEARNING_ERRORS.LEARNING_TOPIC_LIBRARY_PAGE_SIZE_INVALID;
    default:
      return LEARNING_ERRORS.ACTOR_USER_ID_IS_REQUIRED;
  }
}

export class SearchLearningOwnedTopicLibraryUseCase {
  constructor(private readonly reader: LearningOwnedTopicLibraryReaderPort) {}

  async execute(
    command: SearchLearningOwnedTopicLibraryCommand,
  ): Promise<LearningOwnedTopicLibraryPage> {
    const parsed = searchCommandSchema.safeParse(command);
    if (!parsed.success) {
      throw new BadRequestException(validationError(parsed.error.issues[0]));
    }
    return this.reader.searchOwnedTopics(parsed.data);
  }
}
